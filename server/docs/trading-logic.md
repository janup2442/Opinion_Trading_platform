# Trading Logic Explanation

## Order Types in Prediction Markets

### Current Implementation (CORRECT)

In our prediction market, users can:

1. **BUY YES shares** - Betting that the event will happen
2. **BUY NO shares** - Betting that the event will NOT happen  
3. **SELL YES shares** - Selling YES shares they already own
4. **SELL NO shares** - Selling NO shares they already own

### Order Fields Explanation

#### `orderType` Field:
- `"buy"` - User wants to purchase shares
- `"sell"` - User wants to sell shares they own

#### `shareType` Field:
- `"yes"` - YES outcome shares
- `"no"` - NO outcome shares

### Examples:

1. **User thinks event will happen**:
   - `orderType: "buy"`, `shareType: "yes"` → Buy YES shares

2. **User thinks event will NOT happen**:
   - `orderType: "buy"`, `shareType: "no"` → Buy NO shares

3. **User wants to exit YES position**:
   - `orderType: "sell"`, `shareType: "yes"` → Sell YES shares they own

4. **User wants to exit NO position**:
   - `orderType: "sell"`, `shareType: "no"` → Sell NO shares they own

### Volume Calculation

`totalVolume` in events collection represents:
- **Total monetary value** of all trades executed for that event
- **Formula**: Sum of (executedPrice × executedQuantity) for all trades
- **User-driven**: More trading activity = Higher volume
- **Dynamic**: Updates automatically with each trade

Example:
- Trade 1: 10 shares at ₹6.0 = ₹60 volume
- Trade 2: 5 shares at ₹4.0 = ₹20 volume
- **Total Volume**: ₹80

This reflects the actual market activity and liquidity of the event.

### Platform Fee Structure

- **Fixed Rate**: 10% of profit (CONSTANTS.PLATFORM_FEE = 0.10)
- **Applied When**: Event settles and winners are determined
- **Calculation**: 10% of (Payout - Investment) for profitable positions
- **Example**: If user invests ₹100 and wins ₹180, platform takes ₹8 fee (10% of ₹80 profit)
