# Registry operations

Select **Spot** or **USD-M Futures** and open **Accounts → Register account**.
Leave **Binance Demo (paper)** selected for simulated trading. Create system-generated
keys in [Binance Demo Trading](https://demo.binance.com/en/my/settings/api-management).
Enter the account name, API key and secret key only in the form. Choose **Review registration**,
check the account and holdings and choose **Register account**. Repeat in the other market.
USD-M needs single-asset USDT collateral, one-way mode and read access to the paired Spot account.
Switching environments clears both key fields. Live keys are for the Live environment only.

Key removal keeps ownership and history.
Full deletion is a separate operation with preflight and typed confirmation.

Plan exact trading symbols such as `BTCUSDT` and review missing and reference-only
instruments before execution. Holdings capture reads balances and positions. Account
sync may also size and allocate a target. An analytical run cannot place exchange orders.
