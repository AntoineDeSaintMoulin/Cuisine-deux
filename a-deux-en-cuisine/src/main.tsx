import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { GuestWineList, readGuestToken } from './components/wine/GuestWineList';
import './index.css';

// Lien invité (…/#carte=<jeton>) : carte des vins seule, sans charger les données de l'app
const guestToken = readGuestToken(window.location.hash);

createRoot(document.getElementById('root')!).render(guestToken ? <GuestWineList token={guestToken} /> : <App />);
