import '@fontsource-variable/outfit';
import './globals.css';
import { VendorApp } from '../lib/VendorApp';

export const metadata = { title: 'Vendor app', description: 'Orders, workers and earnings for vendor companies' };
export default function Layout({ children }) {
  return <html lang="en"><body><VendorApp>{children}</VendorApp></body></html>;
}
