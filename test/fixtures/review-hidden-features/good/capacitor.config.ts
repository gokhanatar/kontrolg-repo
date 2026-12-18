const config = {
  appId: "com.example.fixture",
  server: {
    url: process.env.DEV_SERVER_URL ? "https://example.test/" + process.env.DEV_SERVER_URL : undefined,
  },
};
export default config;
