// Public links, used when the pwa_url and staff_url settings are blank. The staff page signs in with a code
// emailed to an address in the Staff tab (decision 41). The UiTM-only staff deployment still works as a backup:
// https://script.google.com/macros/s/AKfycbyDrHlZgISTgVhhI35MW-KOwnAXkks10Wj-9AZJ77ahIYO5EViH4ahiR2IYZ6nBTcsj/exec
const APP_URLS = {
  pwa: 'https://mathsyafiq.github.io/food-bank-uitmcpp/',
  staff: 'https://mathsyafiq.github.io/food-bank-uitmcpp/staff/',
};

// Addresses the student app had before. A pwa_url setting that still starts with one of these is treated as
// blank, so posters and the Devices page follow APP_URLS.pwa.
const OLD_PWA_URLS = ['https://mathsyafiq.github.io/food-bank-urhp'];
// The UiTM-only staff link, which staff with a personal Gmail cannot open. A staff_url setting holding it is
// treated as blank, so alert emails link to the staff page every staff member can use (decision 41).
const OLD_STAFF_URLS = ['https://script.google.com/macros/s/AKfycbyDrHlZgISTgVhhI35MW-KOwnAXkks10Wj-9AZJ77ahIYO5EViH4ahiR2IYZ6nBTcsj/exec'];
