// Adds the folder the web version is published in. Everything else is in app.json.
module.exports = ({ config }) => {
  const baseUrl = process.env.WEB_BASE;
  return baseUrl ? { ...config, experiments: { ...config.experiments, baseUrl } } : config;
};
