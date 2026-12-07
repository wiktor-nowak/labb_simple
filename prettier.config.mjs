/** @type {import("prettier").Config & import("prettier-plugin-tailwindcss").PluginOptions} */
const config = {
  plugins: ["prettier-plugin-tailwindcss"],
  // Tailwind v4: the theme (and custom breakpoints tablet/desktop) lives in CSS.
  tailwindStylesheet: "./app/globals.css",
};

export default config;
