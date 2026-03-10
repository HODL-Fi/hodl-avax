export const envVars = {
  // Base URL for the API
  api: process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3000/api",

  PRIVY_APP_ID: process.env.NEXT_PUBLIC_PRIVY_APP_ID!,

  PRIVY_CLIENT_ID: process.env.NEXT_PUBLIC_PRIVY_CLIENT_ID!,

  // Privy signer ID for server-side transaction signing
  // This should be the key quorum ID generated in the Privy Dashboard
  PRIVY_SIGNER_ID: process.env.NEXT_PUBLIC_PRIVY_SIGNER_ID || "",

  // Example: Google Analytics ID
};
