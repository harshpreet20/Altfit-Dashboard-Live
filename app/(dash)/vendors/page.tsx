'use client';

import { useDashboard } from '@/components/DashboardProvider';
import { DataGaps, Stats } from '@/components/ui';

export default function VendorsPage() {
  const { data } = useDashboard();
  if (!data) return null;
  return (
    <>
      <div className="banner info">
        <div>
          <div className="banner-title">Vendor analytics are not in the Dashboard API yet</div>
          <div className="muted">
            The only vendor figure exposed is the number of vendor accounts. Nothing below is estimated. The tables listed exist in AltFit and can be
            added to <code>dashboard_snapshot</code> (see docs/API-GAPS.md).
          </div>
        </div>
      </div>
      <Stats items={[{ label: 'Vendor accounts', value: data.platform?.people_by_role?.vendor ?? 0, info: 'profiles with role = vendor. Onboarding status lives in vendors.status.' }]} />
      <DataGaps
        title="Required for vendor and rewards analytics"
        gaps={[
          { metric: 'Onboarded / active vendors', why: <><code>vendors.status</code>, <code>vendors.profile_setup_at</code>.</> },
          { metric: 'Offers redeemed, discounts', why: <><code>redemptions</code> (points_used, discount_applied), <code>deals</code>.</> },
          { metric: 'QR scans', why: <><code>member_scan_log</code> (vendor_id, method, outcome), <code>scan_acceptances</code>.</> },
          { metric: 'Vendor transactions', why: <><code>purchases</code> (amount, vendor_id, created_at).</> },
          { metric: 'Commission earned', why: <><code>purchases.community_commission_amount</code>.</> },
          { metric: 'Vendor leaderboard, categories', why: <><code>purchases</code> grouped by vendor; <code>vendors.category</code> / <code>business_type</code>.</> },
          { metric: 'Rewards utilisation funnel', why: <>Members with points → scanned → redeemed; from <code>purchases.points_calculated</code>, <code>member_scan_log</code>, <code>redemptions</code>.</> },
          { metric: 'Vendor ratings', why: <><code>vendor_ratings</code>.</> },
        ]}
      />
    </>
  );
}
