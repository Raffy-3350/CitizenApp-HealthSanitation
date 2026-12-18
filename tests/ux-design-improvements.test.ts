import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '..');

test('UX [Tab Bar]: CustomTabBar center Maps button uses Caloocan teal (#176B87) and map icon, not red SOS shield', () => {
  const src = fs.readFileSync(
    path.join(ROOT, 'src/components/navigation/CustomTabBar.tsx'),
    'utf8'
  );
  assert.doesNotMatch(
    src,
    /backgroundColor:\s*["']#DC2626["']/,
    'Center Maps tab button must not use red (#DC2626) which looks like an Emergency/SOS button'
  );
  assert.doesNotMatch(
    src,
    /name="shield\.fill"/,
    'Center Maps tab button must not use shield.fill icon'
  );
  assert.match(src, /#176B87/, 'Center Maps tab button should use Caloocan Teal (#176B87)');
  assert.match(src, /name="(map|location\.fill)"/, 'Center Maps tab button should use a map/location icon');
});

test('UX [HomeScreen]: HomeScreen has no static fake Typhoon/BPLO demo announcements and loads live public announcements', () => {
  const src = fs.readFileSync(
    path.join(ROOT, 'src/features/dashboard/HomeScreen.tsx'),
    'utf8'
  );
  assert.doesNotMatch(
    src,
    /Typhoon Weather Advisory|Online Business Permit Renewal Fast-Track Portal/,
    'HomeScreen must not render hardcoded non-health demo announcements'
  );
  assert.match(
    src,
    /fetchPublicHealthData/,
    'HomeScreen should load live Health & Sanitation announcements from fetchPublicHealthData'
  );
});

test('UX [Searchable Picker]: ThemedPicker provides a search filter when options exceed 12 items (e.g. 188 barangays)', () => {
  const src = fs.readFileSync(
    path.join(ROOT, 'src/components/common/ThemedPicker.tsx'),
    'utf8'
  );
  assert.match(
    src,
    /options\.length\s*>\s*12|searchable/i,
    'ThemedPicker should enable search filtering for long option lists like 188 Caloocan barangays'
  );
  assert.match(
    src,
    /TextInput/,
    'ThemedPicker should render a TextInput search box for long lists'
  );
});

test('UX [1-Tap Choice Cards]: Wastewater, Appointments, and Health Reports render 1-tap selectable cards/chips for short option lists', () => {
  const wsrSrc = fs.readFileSync(
    path.join(ROOT, 'src/features/services/RequestWastewaterServiceScreen.tsx'),
    'utf8'
  );
  assert.match(
    wsrSrc,
    /CITIZEN_WASTEWATER_SERVICES\.map\(/,
    'Wastewater form should render the 3 citizen services as 1-tap cards showing fee totals upfront'
  );

  const reportSrc = fs.readFileSync(
    path.join(ROOT, 'src/features/services/ReportHealthIssueScreen.tsx'),
    'utf8'
  );
  assert.match(
    reportSrc,
    /ISSUE_TYPES\.map\(/,
    'Health Report form should render the 3 issue types as 1-tap selectable chips'
  );

  const modalSrc = fs.readFileSync(
    path.join(ROOT, 'src/features/services/components/HealthServiceModals.tsx'),
    'utf8'
  );
  assert.match(
    modalSrc,
    /SERVICE_TYPES\.map\(/,
    'BookAppointmentModal should render the 4 appointment service types as 1-tap selectable cards'
  );
});

test('UX [Proactive Clinic Hours Hint]: BookAppointmentModal displays clinic operating hours upfront before user submits', () => {
  const modalSrc = fs.readFileSync(
    path.join(ROOT, 'src/features/services/components/HealthServiceModals.tsx'),
    'utf8'
  );
  assert.match(
    modalSrc,
    /Mon[–-]Fri[\s\S]{0,60}8:00 AM|Morning 8:00 AM/i,
    'BookAppointmentModal must show clinic operating hours helper text upfront above/near Date & Time'
  );
});

test('UX [Full-Screen Immunization Workspace]: /health/immunizations renders full-screen matching other health services (not floating modal)', () => {
  const routeSrc = fs.readFileSync(
    path.join(ROOT, 'app/health/immunizations.tsx'),
    'utf8'
  );
  assert.doesNotMatch(
    routeSrc,
    /visible=\{true\}/,
    'app/health/immunizations.tsx must render full-screen instead of a floating modal overlay'
  );
  const screenSrc = fs.readFileSync(
    path.join(ROOT, 'src/features/health/ImmunizationRecordsScreen.tsx'),
    'utf8'
  );
  assert.match(
    screenSrc,
    /chevron\.left/,
    'ImmunizationRecordsScreen should include the standard workspace back button matching other health services'
  );
});

test('UX [Consistent Tab Bar]: StandaloneTabBar matches CustomTabBar with teal (#176B87) center map button (no red shield)', () => {
  const src = fs.readFileSync(
    path.join(ROOT, 'src/components/navigation/StandaloneTabBar.tsx'),
    'utf8'
  );
  assert.doesNotMatch(src, /#DC2626/, 'StandaloneTabBar must not use red (#DC2626) for center Maps button');
  assert.doesNotMatch(src, /name="shield\.fill"/, 'StandaloneTabBar must not use shield.fill icon');
  assert.match(src, /#176B87/, 'StandaloneTabBar center button must use Caloocan Teal (#176B87)');
  assert.match(src, /name="map"/, 'StandaloneTabBar center button must use map icon');
});

test('UX [Full-Screen Service Forms]: All 4 service forms render full-screen with back button (no floating BlurView sheets)', () => {
  for (const rel of [
    'src/features/services/components/HealthServiceModals.tsx',
    'src/features/services/RequestWastewaterServiceScreen.tsx',
    'src/features/services/ReportHealthIssueScreen.tsx',
  ]) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.doesNotMatch(src, /<BlurView/, `${rel} must render full-screen without floating BlurView backdrop`);
    assert.match(src, /arrow-back|chevron\.left/, `${rel} must use a standard back arrow header instead of floating close X`);
  }
});

test('UX [Home Copy & Web Font]: HomeScreen has no scholarship placeholder copy and web selects use sans-serif font', () => {
  const homeSrc = fs.readFileSync(
    path.join(ROOT, 'src/features/dashboard/HomeScreen.tsx'),
    'utf8'
  );
  assert.doesNotMatch(homeSrc, /No recent scholarship activity/, 'HomeScreen must not display leftover scholarship copy');

  const pickerSrc = fs.readFileSync(
    path.join(ROOT, 'src/components/common/ThemedPicker.tsx'),
    'utf8'
  );
  assert.match(pickerSrc, /fontFamily:/, 'ThemedPicker web select must set sans-serif fontFamily');
});
