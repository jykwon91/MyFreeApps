import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { useAiEnabled } from "../useAiEnabled";

const me = vi.fn();
const isAuthenticated = vi.fn();

vi.mock("@platform/ui", () => ({ useIsAuthenticated: () => isAuthenticated() }));
vi.mock("@platform/ui/store/userApi", () => ({
  useGetCurrentUserQuery: (...args: unknown[]) => me(...args),
}));

describe("useAiEnabled", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isAuthenticated.mockReturnValue(true);
  });

  it("is false only when /users/me says ai_enabled is false", () => {
    me.mockReturnValue({ data: { ai_enabled: false } });
    expect(renderHook(() => useAiEnabled()).result.current).toBe(false);
  });

  it("is true when the user may use AI, while loading, and when the server doesn't say", () => {
    me.mockReturnValue({ data: { ai_enabled: true } });
    expect(renderHook(() => useAiEnabled()).result.current).toBe(true);
    me.mockReturnValue({ data: undefined });
    expect(renderHook(() => useAiEnabled()).result.current).toBe(true);
    me.mockReturnValue({ data: { is_superuser: false } });
    expect(renderHook(() => useAiEnabled()).result.current).toBe(true);
  });

  it("does not ask for /users/me when signed out", () => {
    isAuthenticated.mockReturnValue(false);
    me.mockReturnValue({ data: undefined });
    renderHook(() => useAiEnabled());
    expect(me).toHaveBeenCalledWith(undefined, { skip: true });
  });
});
