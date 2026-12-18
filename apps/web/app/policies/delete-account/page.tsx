import { POLICY_LINKS, POLICY_UPDATED, PolicyLayout, policyMetadata, type PolicySection } from "@/components/fixit/policy-page";
import { SITE_EMAIL } from "@/lib/site-contact";

export const metadata = policyMetadata("Delete your account", "How to ask FixIt to delete your account and what happens to your information.");

const sections: PolicySection[] = [
  {
    heading: "Delete it in the app",
    items: [
      "Open the FixIt app and sign in.",
      "Go to your account screen.",
      "Tap Delete account and confirm.",
    ],
  },
  {
    heading: "Or ask us by email",
    paragraphs: [
      `Write to ${SITE_EMAIL} from the email address on your FixIt account and say you want your account deleted. We may ask one question to make sure the request really comes from you. We aim to finish within 30 days.`,
    ],
  },
  {
    heading: "What we delete",
    items: [
      "Your sign-in, name, phone number, email address and saved addresses.",
      "The photos, videos and messages you added to your requests.",
      "Your phone alert settings, if you are a professional.",
    ],
  },
  {
    heading: "What we may keep",
    paragraphs: [
      "We keep, or anonymise, a small amount of information we need for payment and business records, to settle disputes, and to meet legal requirements. Reviews you left for a professional may stay on their profile without your name. Anything we keep is limited to what is needed and is not used to contact you.",
    ],
  },
  {
    heading: "Professionals",
    paragraphs: [
      "If you have a paid plan, cancel it first so you are not billed again. Deleting your account does not by itself refund a payment.",
    ],
  },
];

export default function DeleteAccountPage() {
  return (
    <PolicyLayout
      eyebrow="Your account"
      title="Delete your account"
      href="/policies/delete-account"
      updated={POLICY_UPDATED}
      intro="You can delete your FixIt account at any time. This page explains how, and what happens to your information."
      sections={sections}
      related={POLICY_LINKS}
    />
  );
}
