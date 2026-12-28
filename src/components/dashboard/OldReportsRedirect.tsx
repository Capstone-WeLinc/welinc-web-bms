import { Navigate, useLocation } from 'react-router-dom';
import { oldReportsPath } from '../../lib/dashboardTabs';

/** Spec bms/0076: links to the removed Analytics & AI page open the matching Dashboard tab. */
export default function OldReportsRedirect() {
  return <Navigate to={oldReportsPath(useLocation().search)} replace />;
}
