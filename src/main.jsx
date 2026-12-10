// Transparency SPA retired — single canonical host is product-deliver.
location.replace(
  "https://cursor-sabha-product-deliver.societyos.pages.dev/" +
    location.pathname.replace(/^\//, "") +
    location.search +
    location.hash,
);
