import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { dashboardTab, oldReportsPath } from '../src/lib/dashboardTabs.ts';
import { pageFor, stepForPath } from '../src/lib/help/helpContent.ts';

describe('Dashboard tabs', () => {
  it('reads the tab from the URL and defaults to Overview', () => {
    assert.equal(dashboardTab('forecast'), 'forecast');
    assert.equal(dashboardTab(null), 'overview');
    assert.equal(dashboardTab('nope'), 'overview');
  });

  it('sends old Analytics & AI links to the matching tab', () => {
    assert.equal(oldReportsPath(''), '/admin/dashboard?tab=daily');
    assert.equal(oldReportsPath('?tab=monthly'), '/admin/dashboard?tab=monthly');
    assert.equal(oldReportsPath('?tab=nope'), '/admin/dashboard?tab=daily');
  });

  it('counts a report tab as the reports help page', () => {
    assert.equal(pageFor('/admin/dashboard', '?tab=monthly'), 'reports');
    assert.equal(pageFor('/admin/dashboard'), 'dashboard');
    assert.equal(stepForPath('Administrator', '/admin/dashboard', '?tab=daily'), 'reports');
  });
});
