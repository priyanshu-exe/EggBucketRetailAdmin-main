# Customer Image Not Visible - Fix Instructions

## Root Causes Identified

1. **Expired Signed URLs** - Firebase signed URLs expire after 7 days
2. **Missing CORS configuration** - Storage bucket needs public access
3. **No error handling** - Frontend doesn't show fallback when images fail

## Fixes Applied

### 1. Backend Changes (AdminController.js)
- Changed from signed URLs to **public URLs** that never expire
- Made uploaded files public by default
- New images will now use: `https://storage.googleapis.com/[bucket]/[path]`

### 2. Frontend Changes
- Added fallback to UI Avatars API if image fails to load
- Added `onError` handlers on all customer image tags
- Shows initials-based avatar as fallback

## Steps to Fix Existing Customers

### Option A: Run the Migration Script (Recommended)

1. Navigate to backend directory:
```bash
cd backend
```

2. Run the fix script:
```bash
node scripts/fixImageUrls.js
```

This will:
- Find all customers with old signed URLs
- Make their images public in Firebase Storage
- Update database with new public URLs

### Option B: Configure Firebase Storage Bucket Manually

If you prefer to keep using signed URLs or need to fix CORS:

1. Go to Firebase Console → Storage
2. Select your bucket
3. Go to **Rules** tab and update:

```
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /Customer/{allPaths=**} {
      allow read; // Make customer images publicly readable
      allow write: if request.auth != null;
    }
  }
}
```

4. Go to **CORS** configuration and add:

```json
[
  {
    "origin": ["*"],
    "method": ["GET"],
    "maxAgeSeconds": 3600
  }
]
```

### Option C: Regenerate Signed URLs (Temporary Fix)

If you can't make files public, you can regenerate signed URLs with longer expiration:

Add this endpoint to AdminController.js:

```javascript
const regenerateImageUrls = async (req, res) => {
  try {
    const db = getFirestore();
    const bucket = getStorage().bucket();
    const customers = await db.collection('customers').get();
    
    for (const doc of customers.docs) {
      const data = doc.data();
      if (data.imageUrl && data.imageUrl.includes('googleapis.com')) {
        // Extract file path from old URL
        const urlMatch = data.imageUrl.match(/Customer%2F([^?]+)/);
        if (urlMatch) {
          const filePath = `Customer/${decodeURIComponent(urlMatch[1])}`;
          const file = bucket.file(filePath);
          
          const [newUrl] = await file.getSignedUrl({
            action: 'read',
            expires: Date.now() + 365 * 24 * 60 * 60 * 1000, // 1 year
          });
          
          await doc.ref.update({ imageUrl: newUrl });
        }
      }
    }
    
    res.status(200).json({ message: 'URLs regenerated' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to regenerate URLs' });
  }
};
```

## Verification

After applying fixes:

1. Restart your backend server
2. Clear browser cache (Ctrl+Shift+Delete)
3. Reload the customer pages
4. Images should now display with fallback avatars if needed

## Testing the Fallback

To test if fallback avatars work:
1. Open browser DevTools (F12)
2. Go to Network tab
3. Check for failed image requests (red status codes)
4. The avatar should automatically switch to the UI Avatars service

## Future Prevention

- New customer images will automatically use public URLs
- No more expiration issues
- Graceful fallback if any image fails to load

## Need Help?

If images still don't show:
1. Check browser console for errors (F12 → Console)
2. Verify Firebase Storage bucket name in `.env` file
3. Ensure Firebase Storage is enabled in your project
4. Check if storage bucket has billing enabled (required for public access)
