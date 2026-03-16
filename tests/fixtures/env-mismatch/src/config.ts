// Uses env variables

export const config = {
  database: process.env.DATABASE_URL,
  apiKey: process.env.API_KEY, // Not defined in .env - missing!
  secretToken: process.env.SECRET_TOKEN, // Not defined in .env - missing!
};
