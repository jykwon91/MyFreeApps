import SignInScreen from "../components/SignInScreen";

// Compile-time checks: the @ts-expect-error lines fail `tsc` if a sign-in screen with no in-app path ever typechecks again.
// Nothing here renders, so none of it runs.
describe("SignInScreen props", () => {
  it("only accept a sign-in that stays in the app", () => {
    const ok = [
      <SignInScreen appName="App" key="open" onCreateAccount={jest.fn()} onForgotPassword={jest.fn()} />,
      <SignInScreen appName="App" key="invite" onForgotPassword={jest.fn()} registration="invite_only" />,
    ];
    expect(ok).toHaveLength(2);

    // @ts-expect-error forgot-password has no in-app screen to open
    <SignInScreen appName="App" onCreateAccount={jest.fn()} />;
    // @ts-expect-error an open app must say where sign-up is
    <SignInScreen appName="App" onForgotPassword={jest.fn()} />;
    // @ts-expect-error an open app must say where sign-up is
    <SignInScreen appName="App" onForgotPassword={jest.fn()} registration="open" />;
    // @ts-expect-error an invite-only app has no sign-up to open
    <SignInScreen appName="App" onCreateAccount={jest.fn()} onForgotPassword={jest.fn()} registration="invite_only" />;
    // @ts-expect-error there is no website to fall back to
    <SignInScreen appName="App" onCreateAccount={jest.fn()} onForgotPassword={jest.fn()} webBaseUrl="https://web.test" />;
  });
});
