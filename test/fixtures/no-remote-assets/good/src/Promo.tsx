import icon from './assets/app.png';

// Data APIs are allowed: only assets must be bundled.
const API = 'https://api.example.test/v1/rates';

export function Promo() {
  return <img src={icon} alt="" data-source={API} />;
}
