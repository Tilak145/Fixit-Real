// A customer sign-up asks for six things and every one is required. The browser's
// own "required" mark lets a lone space through, and the address box is not a
// plain field, so the answers are checked here before the account is made.

export interface CustomerSignup {
  fullName: string;
  email: string;
  password: string;
  phone: string;
  address: string;
  city: string;
}

/** What to tell the person about the first thing missing, or null when all is filled in. */
export function missingSignupField(values: CustomerSignup): string | null {
  if (!values.fullName.trim()) return "Please enter your full name.";
  if (!values.email.trim()) return "Please enter your email.";
  if (values.password.length < 8) return "Please choose a password of at least 8 characters.";
  if (values.phone.replace(/\D/g, "").length < 10) return "Please enter your phone number, with area code.";
  if (!values.address.trim()) return "Please enter your address.";
  if (!values.city.trim()) return "Please enter your city.";
  return null;
}
