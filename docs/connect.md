# Connect bookings, WhatsApp and the dashboard

Add each value in Vercel: project `imodoiepale` > Settings > Environment Variables, for Production. Then redeploy, because new values only reach new releases. Never put these values in this repository: it is public.

The parts work separately, so you can stop after any step.

## 1. Dashboard

1. Add `ADMIN_PASSWORD`: a new password of 12 characters or more, used nowhere else.
2. In the Vercel project, open Storage, create an Upstash for Redis database on the free plan, and connect it to `imodoiepale`. Vercel adds the two storage values itself.
3. After the redeploy, sign in at `/admin`. It shows visitors, what they open, and every call.

## 2. Google Calendar

1. In [Google Cloud](https://console.cloud.google.com), create a project and turn on the **Google Calendar API**.
2. Under IAM & Admin > Service Accounts, create an account named `portfolio-bookings`. It needs no roles.
3. Open it, then Keys > Add key > JSON. A file downloads. Treat it like a password.
4. In Google Calendar, open your calendar's settings, share it with the service account's email address, and choose **Make changes to events**.
5. Add these values:
   - `GOOGLE_CLIENT_EMAIL`: `client_email` from the file
   - `GOOGLE_PRIVATE_KEY`: `private_key` from the file, including the BEGIN and END lines
   - `GOOGLE_CALENDAR_ID`: your calendar's ID, from Integrate calendar in its settings. For your main calendar this is your Gmail address.
   - `MEETING_LINK`: optional, your own Meet or Zoom room

Busy times then disappear from the booking window, and each call lands in your calendar.

## 3. WhatsApp message for each call

This uses Meta's official service. Meta's screens change, so names may differ slightly.

1. At [Meta for Developers](https://developers.facebook.com/apps), create an app with the use case **Connect with customers through WhatsApp**.
2. On its API Setup page, choose the number messages are sent from. It must not be your own number, because it messages you. Add your own number as a recipient, then copy the **Phone number ID**, not the phone number.
3. In WhatsApp Manager, create a template named `new_call`, category **Utility**, language **English**, with this text:

       New call request from your portfolio.

       Call: {{1}}
       Name: {{2}}
       When: {{3}}
       Email: {{4}}
       About: {{5}}
       Status: {{6}}

       See every call on your dashboard.

   Meta asks for a sample of each value. Wait until the template is approved.
4. In Business Settings > System users, create one, give it your app and WhatsApp account, and generate a token with `whatsapp_business_messaging`. If you pick an expiry date, messages stop on that day until you replace the token.
5. Add these values:
   - `WHATSAPP_TOKEN`: the token
   - `WHATSAPP_PHONE_ID`: the Phone number ID
   - `WHATSAPP_TO`: your own number with the country code, digits only

Meta may charge for each message. Check its current price for Kenya before you add a payment method.

If a message fails, the booking is still saved when step 1 or 2 is connected, and the dashboard shows "WhatsApp message failed".

## Check it

Book a call on the live site with your own details. It should appear in `/admin`, in your calendar and on WhatsApp. Then delete the test event from your calendar.
