import { detectWallets, connectWallet, watchWallet, getNativeBalance, formatHypeBalance } from "./wallet.js";

const connectButton = document.querySelector("#connect");
const networkStatus = document.querySelector("#network-status");
const walletAddress = document.querySelector("#wallet-address");
const walletProvider = document.querySelector("#wallet-provider");
const nativeBalance = document.querySelector("#native-balance");
const toast = document.querySelector("#toast");
let activeConnection;
let unwatch = () => {};

function notify(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => toast.classList.remove("show"), 3800);
}
function shortAddress(address) { return address ? address.slice(0, 6) + "…" + address.slice(-4) : "—"; }
async function refreshBalance(connection) {
  try {
    const balance = await getNativeBalance(connection.provider, connection.address);
    if (activeConnection?.address === connection.address) nativeBalance.textContent = formatHypeBalance(balance) + " HYPE";
  } catch { nativeBalance.textContent = "Unavailable"; }
}
function render(connection) {
  activeConnection = connection;
  walletAddress.textContent = shortAddress(connection.address);
  walletProvider.textContent = connection.walletName + " · connected";
  networkStatus.textContent = "CONNECTED";
  connectButton.textContent = shortAddress(connection.address);
  nativeBalance.textContent = "Loading…";
  refreshBalance(connection);
}

connectButton.addEventListener("click", async () => {
  const wallets = detectWallets();
  if (!wallets.length) { notify("No EVM wallet detected. Install Phantom or another EVM wallet."); return; }
  const selected = wallets.find((wallet) => wallet.isPhantom) || wallets[0];
  connectButton.disabled = true;
  connectButton.textContent = "Connecting…";
  try {
    const connection = await connectWallet(selected.provider);
    unwatch();
    render(connection);
    unwatch = watchWallet(connection.provider, {
      onAccountsChanged(accounts) {
        if (!accounts?.length) {
          activeConnection = undefined;
          walletAddress.textContent = "—";
          nativeBalance.textContent = "—";
          walletProvider.textContent = "No wallet connected";
          networkStatus.textContent = "NOT CONNECTED";
          connectButton.textContent = "Connect wallet ↗";
        } else render({ ...connection, address: accounts[0] });
      },
      onChainChanged(chainId) {
        if (chainId !== 99901) { networkStatus.textContent = "WRONG NETWORK"; notify("Switch back to Elysium before using NOIR."); }
        else if (activeConnection) networkStatus.textContent = "CONNECTED";
      },
      onDisconnect() {
        activeConnection = undefined;
        networkStatus.textContent = "NOT CONNECTED";
        walletAddress.textContent = "—";
        nativeBalance.textContent = "—";
        walletProvider.textContent = "No wallet connected";
        connectButton.textContent = "Connect wallet ↗";
      }
    });
    notify("Wallet connected to Elysium. Trading remains disabled during foundation build.");
  } catch (error) {
    notify(error?.message || "Wallet connection failed.");
    connectButton.textContent = "Connect wallet ↗";
  } finally { connectButton.disabled = false; }
});
