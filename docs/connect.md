# Connect bookings, WhatsApp and the dashboard

Add each value in Vercel: project `imodoiepale` > Settings > Environment Variables, for Production. Then redeploy, because new values only reach new releases. Never put these values in this repository: it is public.

The parts work separately, so you can stop after any step.

## 1. Dashboard

1. Add `ADMIN_PASSWORD`: a new password of 12 characters or more, used nowhere else.
2. In the Vercel project, open Storage, create an Upstash for Redis database on the free plan, and connect it to `imodoiepale`. Vercel adds the two storage values itself.
3. After the redeploy, sign in at `/admin`. It shows visitors, what they open, and every call.

## 2. Google Calendar

There is no secret key. Vercel signs a short-lived pass for the live site, and Google accepts only that pass.

1. In [Google Cloud](https://console.cloud.google.com), create a project and turn on the Google Calendar, IAM, IAM Service Account Credentials and Security Token Service APIs.
2. Under IAM & Admin > Service Accounts, create an account. It needs no roles and no key.
3. Under Workload Identity Federation, create a pool with an OpenID Connect provider:
   - Issuer: `https://oidc.vercel.com/TEAM`
   - Allowed audience: `https://vercel.com/TEAM`
   - Mapping: `google.subject` = `assertion.sub`
   - Condition: `assertion.sub == 'owner:TEAM:project:PROJECT:environment:production'`
4. On the service account, give the role **Workload Identity User** to `principal://iam.googleapis.com/projects/NUMBER/locations/global/workloadIdentityPools/POOL/subject/owner:TEAM:project:PROJECT:environment:production`.
5. In Google Calendar, share your calendar with the service account's email address and choose **Make changes (see private events as free/busy)**.
6. Add these values:
   - `GOOGLE_CLIENT_EMAIL`: the service account's email address
   - `GOOGLE_PROVIDER`: `projects/NUMBER/locations/global/workloadIdentityPools/POOL/providers/PROVIDER`
   - `GOOGLE_CALENDAR_ID`: your calendar's ID, from Integrate calendar in its settings
   - `MEETING_LINK`: optional, your own Meet or Zoom room

Busy times then disappear from the booking calendar, and each call lands in your calendar. Previews and your own machine cannot reach the calendar.

## 3. WhatsApp message for each call

This uses [Evolution API](https://github.com/EvolutionAPI/evolution-api) on your own server.

1. Give the server a web address with https. Without https the site will not send to it.
2. Create an instance and scan its QR code with the phone that sends the messages. A second number is best: a message to yourself may arrive without a sound.
3. Add these values:
   - `EVOLUTION_URL`: the server's address, for example `https://whatsapp.example.com`
   - `EVOLUTION_INSTANCE`: the instance's name
   - `EVOLUTION_KEY`: that instance's own key, not the server's main key
   - `WHATSAPP_TO`: the number that gets the messages, with the country code, digits only

Evolution API is not an official WhatsApp product, so WhatsApp can disconnect or block the sending number. Scan the QR code again if messages stop.

With storage connected too, a summary of the day before arrives each morning between 7:00 and 7:15 in Nairobi. Quiet days are included, so a missing message means something is wrong. It names well-known sites only; the dashboard has the full list of where people came from.

Visitors who leave a WhatsApp number get a confirmation from your number: the time, the length and how to change it. It is always the same message, with nothing the visitor wrote in it, and one number gets at most two a day.

If a message fails, the booking is still saved when step 1 or 2 is connected, and the dashboard shows "WhatsApp message failed".

## Check it

Book a call on the live site with your own details. It should appear in `/admin`, in your calendar and on WhatsApp. Then delete the test event from your calendar.
