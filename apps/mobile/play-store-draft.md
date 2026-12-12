# FixIt: Google Play listing and Data safety draft

Draft written 2026-12-12 from the code in `apps/mobile`. Nothing here has been
submitted. Check every answer yourself before you paste it into Play Console:
you are the one who signs the declaration.

## 1. Store listing

**App name** (30 characters max): `FixIt: Home Repair Quotes`

**Short description** (80 max):
`Describe a home repair once and compare prices from local Akron pros.`

**Full description** (4,000 max):

> FixIt helps you get home repairs done without calling around.
>
> Describe the job once. Add photos or a short video so pros can see the problem.
> Local professionals send you their prices, and you choose who to hire. Only the
> pro you choose receives your phone number and address.
>
> HOW IT WORKS
> 1. Tell us what is wrong and where you are.
> 2. Compare itemized quotes. Each one lists labor, materials and timing the same
>    way, and you see at most four prices per job.
> 3. Pick your pro. The other quotes close.
>
> WHAT YOU GET
> - Free to request, with no obligation to hire anyone.
> - No cold calls: your contact details stay private until you accept a quote.
> - Reviews only from customers whose job with that pro is finished.
> - A "Verified" mark that means a person checked the pro's license and
>   insurance. Pros without both checks do not get it.
> - Messages, visits and quotes for each job in one place.
>
> SERVICES
> Plumbing, electrical, HVAC, garage doors, roofing, appliance repair, handyman,
> cleaning, pest control and landscaping.
>
> WHERE
> FixIt is serving Akron and Cuyahoga Falls, Ohio. More cities are coming soon.
>
> FOR PROFESSIONALS
> Local pros can sign in to manage leads, hours, service areas and visits from
> the app. Plans are managed on the website.
>
> Questions? support@fixitls.com

**Category:** House & Home. **Tags:** home services, home repair.
**Contact email:** support@fixitls.com. **Website:** https://www.fixitls.com
**Privacy policy URL:** https://www.fixitls.com/policies/privacy

Do not claim a number of pros until you have approved ones: the handover says
there were none live. Do not add "best", "#1" or "guaranteed".

**Screenshots needed (you take these):** at least 2 phone screenshots; 4 to 8 is
better (home, request form, quotes compared, pro profile, messages). Icon
512x512, feature graphic 1024x500.

## 2. Data safety form

No analytics, advertising, crash-reporting or Firebase Analytics package is in
`apps/mobile/package.json`.

| Data type | Collected | Shared | Why | Optional |
|---|---|---|---|---|
| Name | Yes | Yes, to the pro the customer accepts | App functionality | No |
| Email address | Yes | No | Account, sign-in | No |
| Phone number | Yes | Yes, to the accepted pro | App functionality | Yes |
| Address (service address typed in) | Yes | Yes, to the accepted pro | App functionality | No |
| Photos and videos | Yes | Yes, only to pros who can see the job | App functionality | Yes |
| Other messages | Yes (messages with pros) | Yes, to the pro in that job | App functionality | No |
| Device or other IDs (push token, pros only) | Yes | No | App functionality (lead alerts) | Yes |
| Purchase history (a pro's plan status) | Yes | No | App functionality | n/a |

- **Location:** not collected. The app never reads the phone's GPS. The address is
  typed by the user and listed above.
- **Financial info:** not collected by the app. Card details are entered on
  Stripe's own page in the phone's browser.
- **Is data encrypted in transit?** Yes (HTTPS to Supabase).
- **Can users ask for deletion?** Yes. The app has a Delete account button
  (`features/auth.tsx`), and users can also email support@fixitls.com.
- **Sold or used for ads?** No.

Marking name, phone and address as "shared" is the safer choice, because they go
to a pro the user picks. Google may treat that as a user-directed transfer, but
declaring it avoids a mismatch.

## 3. Other forms

- **Content rating (IARC):** no violence, sexual content, gambling or drugs.
  Answer "yes" to users communicating with each other (messages with pros).
- **Ads:** No ads.
- **Target audience:** 18 and over.
- **Account deletion:** Play asks for a web page where people can request
  deletion. The privacy policy says users can ask, but there is no dedicated
  deletion page I could find. Either add a short "Delete your account" section
  to the website or use the privacy policy link, and decide which you prefer.
- **App access:** reviewers need a way in. Create a test customer account for
  Google and give its details in Play Console's "App access" section. Do not
  reuse a real person's account.

## 4. Things to check before submitting

1. **Pro plans and Google's payment rules.** Pros buy a monthly plan through
   Stripe in the phone's browser. Google requires Google Play Billing for some
   digital purchases made in an app. Whether a lead-tools subscription counts is
   not something I can decide. Read the Play Payments policy, or hide the plan
   purchase in the Android app and sell plans only on the website.
2. **Redirect URL.** `fixit://auth/callback` must be listed in Supabase under
   Authentication, URL Configuration.
3. **Phone alerts.** Need the Expo project ID and a Firebase file (see earlier).
4. **Test accounts.** Per your notes, the old @fixit.test accounts were deleted.
   Make a fresh one for Google's reviewers.
