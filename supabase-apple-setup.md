# Setting Up Sign in with Apple for Supabase

## Prerequisites

1. Apple Developer Account ($99/year)
2. Supabase project created

## Step 1: Create App ID in Apple Developer Portal

1. Go to [developer.apple.com](https://developer.apple.com)
2. Navigate to **Certificates, Identifiers & Profiles**
3. Click **Identifiers** → **+** (Add new)
4. Select **App IDs** → Continue
5. Select **App** → Continue
6. Fill in:
   - **Description**: Habitual App
   - **Bundle ID**: `com.yourname.habitual` (use reverse domain notation)
7. Enable **Sign in with Apple** capability
8. Click **Continue** → **Register**

## Step 2: Create Services ID

1. Still in **Identifiers**, click **+** again
2. Select **Services IDs** → Continue
3. Fill in:
   - **Description**: Habitual Web Service
   - **Identifier**: `com.yourname.habitual.web` (or similar)
4. Enable **Sign in with Apple**
5. Click **Configure** next to Sign in with Apple
6. Add your domain:
   - **Primary App ID**: Select the App ID you created
   - **Website URLs**:
     - Domains: `yourdomain.com` (or `yourproject.supabase.co` for testing)
     - Return URLs: `https://yourproject.supabase.co/auth/v1/callback`
7. Click **Save** → **Continue** → **Register**

## Step 3: Create Key for Sign in with Apple

1. Go to **Keys** section
2. Click **+** (Create a new key)
3. Fill in:
   - **Key Name**: Habitual Sign in with Apple Key
4. Enable **Sign in with Apple**
5. Click **Configure** → Select your Primary App ID
6. Click **Save** → **Continue** → **Register**
7. **IMPORTANT**: Download the `.p8` key file (you can only download it once!)
8. Note the **Key ID** shown

## Step 4: Configure Supabase

1. Go to your Supabase Dashboard
2. Navigate to **Authentication** → **Providers**
3. Find **Apple** and enable it
4. Fill in:
   - **Services ID**: The Services ID you created (e.g., `com.yourname.habitual.web`)
   - **Secret Key**: The contents of the `.p8` file you downloaded
   - **Key ID**: The Key ID from Step 3
   - **Team ID**: Found in top-right of Apple Developer portal (under your name)

## Step 5: Update Redirect URLs

In Supabase Dashboard → **Authentication** → **URL Configuration**:
- Add your redirect URL: `https://yourproject.supabase.co/auth/v1/callback`

## Testing

1. On iOS/macOS: Sign in with Apple will use Face ID/Touch ID automatically
2. On web: Will redirect to Apple's sign-in page
3. After successful auth, you'll be redirected back to your app

## Notes

- **Face ID/Touch ID**: Works automatically on iOS/macOS Safari when using Sign in with Apple
- **First time**: Users will need to authorize the app through Apple's flow
- **Subsequent logins**: On Apple devices, Face ID/Touch ID will be used automatically
- **Web**: Will always go through Apple's web flow

## Troubleshooting

- **"Invalid client"**: Check Services ID matches exactly
- **"Invalid redirect"**: Ensure return URL in Apple Developer matches Supabase callback URL
- **Key issues**: Make sure `.p8` file is correct and Key ID matches

