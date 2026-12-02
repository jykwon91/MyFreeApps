import { SupportScreen } from "@platform/mobile";
import { API_BASE_URL } from "../src/constants/api";

export default function SupportRoute() {
  return <SupportScreen apiBaseUrl={API_BASE_URL} />;
}
