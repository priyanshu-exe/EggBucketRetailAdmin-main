import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

// Initialize Firebase Admin SDK
admin.initializeApp({
  credential: admin.credential.cert({
    type: process.env.TYPE,
    project_id: process.env.PROJECT_ID,
    private_key_id: process.env.PRIVATE_KEY_ID,
private_key: process.env.PRIVATE_KEY?.replace(/\\n/g, "\n"),
    client_email: process.env.CLIENT_EMAIL,
    client_id: process.env.CLIENT_ID,
    auth_uri: process.env.AUTH_URI,
    token_uri: process.env.TOKEN_URI,
    auth_provider_x509_cert_url: process.env.AUTH_PROVIDER_X509_CERT_URL,
    client_x509_cert_url: process.env.CLIENT_X509_CERT_URL,
    universe_domain: "googleapis.com",
  }),
  storageBucket: process.env.STORAGE_BUCKET,
});

const fixImageUrls = async () => {
  try {
    const db = getFirestore();
    const bucket = getStorage().bucket();
    const customersSnapshot = await db.collection('customers').get();

    console.log(`Found ${customersSnapshot.size} customers`);
    let fixedCount = 0;
    let errorCount = 0;

    for (const doc of customersSnapshot.docs) {
      const customerData = doc.data();
      const oldImageUrl = customerData.imageUrl;

      if (!oldImageUrl) {
        console.log(`Customer ${doc.id} has no imageUrl, skipping...`);
        continue;
      }

      try {
        // Extract the file path from the old URL
        let filePath;
        
        // If it's a signed URL, extract the file path
        if (oldImageUrl.includes('googleapis.com')) {
          const urlObj = new URL(oldImageUrl);
          const pathParts = urlObj.pathname.split('/');
          
          // For signed URLs: /storage/v1/b/bucket-name/o/encoded-path
          // For public URLs: /bucket-name/path
          if (pathParts.includes('o')) {
            const encodedPath = pathParts[pathParts.indexOf('o') + 1];
            filePath = decodeURIComponent(encodedPath);
          } else {
            filePath = pathParts.slice(2).join('/');
          }
        } else {
          console.log(`Unexpected URL format for customer ${doc.id}: ${oldImageUrl}`);
          errorCount++;
          continue;
        }

        console.log(`Processing customer ${doc.id}, file: ${filePath}`);

        // Check if file exists
        const file = bucket.file(filePath);
        const [exists] = await file.exists();

        if (!exists) {
          console.log(`File not found: ${filePath}, skipping...`);
          errorCount++;
          continue;
        }

        // Make the file public
        await file.makePublic();

        // Generate new public URL
        const newImageUrl = `https://storage.googleapis.com/${bucket.name}/${filePath}`;

        // Update the customer document
        await db.collection('customers').doc(doc.id).update({
          imageUrl: newImageUrl
        });

        console.log(`✓ Fixed customer ${doc.id}: ${customerData.name}`);
        fixedCount++;

      } catch (err) {
        console.error(`Error processing customer ${doc.id}:`, err.message);
        errorCount++;
      }
    }

    console.log(`\n=== Summary ===`);
    console.log(`Total customers: ${customersSnapshot.size}`);
    console.log(`Fixed: ${fixedCount}`);
    console.log(`Errors: ${errorCount}`);
    console.log(`Skipped: ${customersSnapshot.size - fixedCount - errorCount}`);

    process.exit(0);
  } catch (error) {
    console.error('Fatal error:', error);
    process.exit(1);
  }
};

fixImageUrls();
