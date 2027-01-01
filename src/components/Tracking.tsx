import { API } from '../api';
import BookButton from './Booking';
import Scene from './Scene';
import ShipmentStatus from './ShipmentStatus';
import StatusRequest from './StatusRequest';

export default function Tracking() {
  return (
    <Scene id="tracking" labelledBy="tracking-title">
      <p className="kicker">Shipment Tracking</p>
      <h2 id="tracking-title">Track Your Shipment</h2>
      <p className="lede">{API ? 'Enter your tracking ID or booking number to see the latest status.' : 'For actual shipment tracking, contact our team with your booking reference.'}</p>
      {API ? <><ShipmentStatus /><BookButton /></> : <StatusRequest />}
    </Scene>
  );
}
