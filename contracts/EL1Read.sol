// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title EL1Read adapter for Elysium
/// @notice Reads HyperCore state through the EL1Read precompiles, the same
/// addresses and raw ABI as HyperEVM. Calls carry NO function selector:
/// the argument is abi.encode(uint32 perpIndex), or empty for the block
/// number. Live on Elysium testnet (chain 99801) as an alpha; HedgeBasket
/// reads the same precompiles from its server today, and a hedged
/// Composite can call this adapter onchain when they reach mainnet.
/// @dev Prices are scaled by 10^(6 - szDecimals). Divide the raw uint64
/// by that factor to get dollars.
contract EL1Read {
    address internal constant MARK_PX = 0x0000000000000000000000000000000000000806;
    address internal constant ORACLE_PX = 0x0000000000000000000000000000000000000807;
    address internal constant L1_BLOCK_NUMBER = 0x0000000000000000000000000000000000000809;
    address internal constant PERP_ASSET_INFO = 0x000000000000000000000000000000000000080a;
    address internal constant BBO = 0x000000000000000000000000000000000000080e;

    error PrecompileUnavailable(address precompile, uint32 perpIndex);

    struct PerpAssetInfo {
        string coin;
        uint32 marginTableId;
        uint8 szDecimals;
        uint8 maxLeverage;
        bool onlyIsolated;
    }

    function _read(address precompile, uint32 perpIndex) internal view returns (bytes memory out) {
        (bool ok, bytes memory data) = precompile.staticcall(abi.encode(perpIndex));
        if (!ok || data.length == 0) revert PrecompileUnavailable(precompile, perpIndex);
        return data;
    }

    /// @notice HyperCore block number the precompiles are reading from.
    function l1BlockNumber() external view returns (uint64) {
        (bool ok, bytes memory data) = L1_BLOCK_NUMBER.staticcall("");
        if (!ok || data.length < 32) revert PrecompileUnavailable(L1_BLOCK_NUMBER, 0);
        return abi.decode(data, (uint64));
    }

    /// @notice Mark price of a perp, raw. Scale: 10^(6 - szDecimals).
    function markPx(uint32 perpIndex) external view returns (uint64) {
        return abi.decode(_read(MARK_PX, perpIndex), (uint64));
    }

    /// @notice Oracle price of a perp, raw. Scale: 10^(6 - szDecimals).
    function oraclePx(uint32 perpIndex) external view returns (uint64) {
        return abi.decode(_read(ORACLE_PX, perpIndex), (uint64));
    }

    /// @notice Best bid and ask of a perp, raw. Either side can be zero
    /// when that side of the book is empty.
    function bbo(uint32 perpIndex) external view returns (uint64 bid, uint64 ask) {
        return abi.decode(_read(BBO, perpIndex), (uint64, uint64));
    }

    /// @notice Coin name and sizing rules for a perp index. This is how
    /// HedgeBasket maps a Composite leg to its hedge: probe indices,
    /// match the coin, then read its prices.
    function perpAssetInfo(uint32 perpIndex) external view returns (PerpAssetInfo memory) {
        return abi.decode(_read(PERP_ASSET_INFO, perpIndex), (PerpAssetInfo));
    }

    /// @notice Short size, in perp units scaled by 1e6, that hedges a
    /// dollar exposure at the current mark price.
    /// @param perpIndex Perp to short, for example 135 for HYPE on testnet.
    /// @param exposureUsd1e6 Dollar exposure scaled by 1e6.
    /// @param szDecimals From perpAssetInfo for the same index.
    function hedgeSize1e6(uint32 perpIndex, uint256 exposureUsd1e6, uint8 szDecimals)
        external
        view
        returns (uint256 units1e6)
    {
        uint64 raw = abi.decode(_read(MARK_PX, perpIndex), (uint64));
        require(raw > 0, "EL1Read: zero mark");
        // mark dollars = raw / 10^(6 - szDecimals)
        // units = exposure / mark, kept at 1e6 scale throughout.
        units1e6 = (exposureUsd1e6 * (10 ** uint256(6 - szDecimals))) / raw;
    }
}
