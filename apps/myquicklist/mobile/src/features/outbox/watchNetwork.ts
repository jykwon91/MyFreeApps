import NetInfo from "@react-native-community/netinfo";

/** Tells `onChange` whether the phone has a network: false only once it knows it has none (not while it doesn't know). */
export function watchNetwork(onChange: (isOnline: boolean) => void): () => void {
  return NetInfo.addEventListener(({ isConnected }) => onChange(isConnected !== false));
}
