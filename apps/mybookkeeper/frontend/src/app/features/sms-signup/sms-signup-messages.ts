export const SMS_SIGNUP_MESSAGES = {
  openIntro:
    "Your landlord uses MyBookkeeper to keep track of rent. Leave your name and mobile number here, and choose whether you'd like reminders by text.",
  linkIntro:
    "Your landlord uses MyBookkeeper to keep track of rent and sent you this link. Enter your mobile number, and choose whether you'd like reminders by text.",
  nameRequired: "Enter your name.",
  phoneRequired: "Enter your mobile number.",
  phoneInvalid: "Enter a US mobile number, like (713) 555-0100.",
  captchaRequired: "Complete the captcha to continue.",
  couldNotSend: "We couldn't send the form. Check your connection and try again.",
  tooMany: "Too many sign-ups from this network. Try again in an hour.",
  linkInvalidHeading: "This link doesn't work anymore",
  linkCheckFailed: "We couldn't open this sign-up link. Check your connection and try again.",
} as const;
