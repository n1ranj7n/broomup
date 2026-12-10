import { Redirect } from 'expo-router';
// The centre tab is a button that opens the camera; this route only exists to hold its slot.
export default function ReportTab() {
  return <Redirect href="/camera" />;
}
