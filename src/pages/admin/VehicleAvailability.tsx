import { RepairPanel } from '../../components/shared/Repairs';
import * as Tabs from '@radix-ui/react-tabs';
import type { ApiCrew } from '../../lib/api-shapes';
import { FilterChoice, FilterPanel, FilterSection, FilterSelect } from '../../components/ui/FilterPanel';
import PageHeader from '../../components/pageheader/Pageheader';
import CardPagination from '../../components/ui/CardPagination';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, BusFront, CalendarDays, CheckCircle2, CloudOff, Eye, Gauge, Info, MapPinned, Search, Truck, User, UserCheck, UserRoundX } from 'lucide-react';
import ModalHeader from '../../components/ui/ModalHeader';
import { DatePicker } from '../../components/ui/DatePicker';
import { api } from '../../lib/api';
import { formatPhoneLocal } from '../../lib/phone';
import type { CrewAvailabilityWeekday, CrewStatus, CrewWeeklyAvailability, Driver, Helper, Vehicle, VehicleStatus } from '../../lib/types';
import { useApp } from '../../contexts/AppContext';
import { Dialog, DialogContent } from '../../components/ui/Dialog';
import { FRESH_FLEET, availabilityPageUrl, filterOptions, fleetUpdatedLabel, readAvailabilityPage, type FleetSource } from '../../lib/fleet-source';

type ActiveTab = 'vehicles' | 'drivers' | 'helpers';

type DisplayVehicleStatus = 'Available' | 'Assigned' | 'In Transit' | 'Under Maintenance' | 'Under Repair' | 'Unavailable';

type VehicleCrewMember = { id: string; name: string };
type VehicleAvailabilityRecord = Vehicle & {
  plateNumber?: string;
  truckTypeId?: string;
  dimensions?: string | null;
  capacityKg?: number | null;
  requiredHelpersMin?: number;
  requiredHelpersMax?: number;
  driver?: VehicleCrewMember | null;
  helpers?: VehicleCrewMember[];
  /** Set on the "Unavailable" filter's results: number coding applies right now (spec bms/0083). */
  numberCoding?: { start?: string; end?: string } | null;
  currentAssignment?: {
    bookingNumber?: string | null;
    jobOrderNumber?: string | null;
    service?: string | null;
    date?: string | null;
    startTime?: string | null;
    endTime?: string | null;
    route?: string | null;
  } | null;
  upcomingSchedule?: Array<{ date: string; time?: string | null; bookingNumber: string; locationCode: string }>;
  statusDetails?: { reason?: string | null; since?: string | null; expectedBack?: string | null; remarks?: string | null } | null;
};

const VEHICLE_FILTERS: Array<DisplayVehicleStatus | 'All'> = ['All', 'Available', 'Assigned', 'In Transit', 'Under Maintenance', 'Under Repair', 'Unavailable'];
const DRIVER_FILTERS: Array<CrewStatus | 'All'> = ['All', 'Available', 'Unavailable', 'On Duty', 'On Leave'];
const HELPER_FILTERS: Array<CrewStatus | 'All'> = ['All', 'Available', 'Unavailable', 'On Duty', 'On Leave'];

function displayHelperStatus(status?: string | null): CrewStatus {
  const normalized = (status || 'Unavailable').trim().toLowerCase().replace(/[_-]+/g, ' ');
  if (normalized === 'off duty') return 'Unavailable';
  return (status || 'Unavailable') as CrewStatus;
}

// Cards sit 2 or 3 across, so each batch is a multiple of 6 to keep every row full.
/** Cards per page: four rows of the three-column grid. */
const CARDS_PER_PAGE = 12;

function normalizeHelper(helper: Helper): Helper {
  return { ...helper, status: displayHelperStatus(helper.status) };
}

function mapVehicleStatus(status?: string): VehicleStatus {
  switch (status) {
    case 'AVAILABLE':
    case 'Available':
      return 'Available';
    case 'IN_TRANSIT':
    case 'In Transit':
      return 'In Transit';
    case 'UNDER_MAINTENANCE':
    case 'Under Maintenance':
      return 'Under Maintenance';
    case 'UNDER_REPAIR':
    case 'Under Repair':
      return 'Under Repair';
    default:
      return 'Available';
  }
}

function normalizeVehicle(vehicle: Partial<Omit<VehicleAvailabilityRecord, 'status'>> & {status?:string}): VehicleAvailabilityRecord {
  const plate = vehicle.plateNumber || vehicle.plate || '—';
  return {
    id: vehicle.id || plate,
    plate,
    alias: vehicle.alias || plate,
    brand: vehicle.brand || '',
    model: vehicle.model || '',
    type: vehicle.type || 'Truck',
    year: vehicle.year || new Date().getFullYear(),
    capacity: vehicle.capacity || '',
    color: vehicle.color || '',
    fuel: vehicle.fuel || '',
    status: mapVehicleStatus(vehicle.status),
    // Spec bms/0089: a truck with no helper count recorded shows 1 helper
    requiredHelpers: vehicle.requiredHelpers || 1,
    mileage: vehicle.mileage || 0,
    lastMaintenance: vehicle.lastMaintenance || '',
    nextMaintenance: vehicle.nextMaintenance || '',
    driverId: vehicle.driverId || null,
    isAssigned: Boolean(vehicle.isAssigned),
    isInTransit: Boolean(vehicle.isInTransit),
    garage: vehicle.garage || '',
    truckTypeId: vehicle.truckTypeId || vehicle.type || '',
    dimensions: vehicle.dimensions || '',
    capacityKg: vehicle.capacityKg ?? null,
    requiredHelpersMin: vehicle.requiredHelpersMin || vehicle.requiredHelpers || 1,
    requiredHelpersMax: vehicle.requiredHelpersMax || vehicle.requiredHelpers || 1,
    driver: vehicle.driver || null,
    helpers: Array.isArray(vehicle.helpers) ? vehicle.helpers : [],
    currentAssignment: vehicle.currentAssignment || null,
    upcomingSchedule: Array.isArray(vehicle.upcomingSchedule) ? vehicle.upcomingSchedule : [],
    statusDetails: vehicle.statusDetails || null,
    numberCoding: vehicle.numberCoding || null,
  };
}

function normalizeDriver(driver: ApiCrew): Driver {
  const fullName = driver.fullName || driver.name || '';
  return {
    id: driver.id || '',
    userId: driver.userId || '',
    fullName,
    contact: driver.contact || '',
    email: driver.email || '',
    address: driver.address || '',
    licenseNo: driver.licenseNo || driver.licenseNumber || '',
    licenseType: driver.licenseType || 'Professional',
    licenseExpiry: driver.licenseExpiry || '',
    status: displayHelperStatus(driver.status || driver.crewStatus),
    availabilityReason: driver.availabilityReason ?? null,
    availabilityWeekdays: driver.availabilityWeekdays,
    availabilityIsSet: driver.availabilityIsSet ?? false,
    emergencyName: driver.emergencyName || '',
    emergencyContact: driver.emergencyContact || '',
    vehicleId: driver.vehicleId || null,
    leaveUntil: driver.leaveUntil,
  };
}

function formatContactForDisplay(contact?: string | null) {
  if (!contact?.trim()) return '';
  return formatPhoneLocal(contact);
}

function fullVehicleModel(vehicle: Vehicle) {
  return [vehicle.brand, vehicle.model].filter(Boolean).join(' ') || '-';
}

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() ?? '')
    .join('');
}

// "Assigned" means an open booking with its crew from today onward (spec bms/0086).
function getDisplayVehicleStatus(vehicle: VehicleAvailabilityRecord): DisplayVehicleStatus {
  if (vehicle.numberCoding) return 'Unavailable';
  const backendStatus = vehicle.status;
  if (backendStatus === 'Under Maintenance') return 'Under Maintenance';
  if (backendStatus === 'Under Repair') return 'Under Repair';
  if (backendStatus === 'In Transit' || vehicle.isInTransit) return 'In Transit';
  if (backendStatus === 'Available') return vehicle.isAssigned ? 'Assigned' : 'Available';
  return 'Available';
}

type RawVehicle = Partial<Omit<VehicleAvailabilityRecord, 'status'>> & { status?: string };
type AvailabilityAnswer = RawVehicle[] | { vehicles?: RawVehicle[]; fleet?: FleetSource; total?: number; page?: number; garages?: string[]; types?: string[]; codingUnchecked?: boolean };
// The server searches, filters and pages the trucks, and reads bookings only for the page shown
// (spec bms/0032); `include=fleet` adds whether the list is VMMMS's latest answer (spec bms/0026).
const SEARCH_DELAY_MS = 300;

function manilaToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

const WEEKDAY_LABELS: ReadonlyArray<[CrewAvailabilityWeekday, string]> = [
  ['MONDAY', 'Mon'],
  ['TUESDAY', 'Tue'],
  ['WEDNESDAY', 'Wed'],
  ['THURSDAY', 'Thu'],
  ['FRIDAY', 'Fri'],
  ['SATURDAY', 'Sat'],
  ['SUNDAY', 'Sun'],
];

function availableDaysText(weekdays?: CrewWeeklyAvailability, isSet?: boolean) {
  if (!isSet || !weekdays) return 'Schedule not set';
  const days = WEEKDAY_LABELS.filter(([weekday]) => weekdays[weekday]).map(([, label]) => label);
  return days.length ? days.join(', ') : 'No days selected';
}

export default function VehicleAvailability() {
  const navigate = useNavigate();
  const { user } = useApp();
  const [vehicles, setVehicles] = useState<VehicleAvailabilityRecord[]>([]);
  const [vehiclesLoading, setVehiclesLoading] = useState(true);
  const [vehiclesError, setVehiclesError] = useState(false);
  const [vehicleRetry, setVehicleRetry] = useState(0);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [helpers, setHelpers] = useState<Helper[]>([]);
  const [activeTab, setActiveTab] = useState<ActiveTab>('vehicles');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [garageFilter, setGarageFilter] = useState<string>('All');
  const [typeFilter, setTypeFilter] = useState<string>('All');
  const [fleet, setFleet] = useState<FleetSource>(FRESH_FLEET);
  const [page, setPage] = useState(1);
  const [codingUnchecked, setCodingUnchecked] = useState(false);
  // Spec bms/0032: the server sends one page of trucks, how many match, and the filter menus' values
  const [vehiclesTotal, setVehiclesTotal] = useState(0);
  const [vehicleGarages, setVehicleGarages] = useState<string[]>([]);
  const [vehicleTypes, setVehicleTypes] = useState<string[]>([]);
  const [selectedDate, setSelectedDate] = useState(manilaToday);
  const [crewAvailabilityError, setCrewAvailabilityError] = useState(false);
  const [vehicleSearch, setVehicleSearch] = useState('');
  const vehicleRequest = useRef(0);
  const vehiclePageUrl = useRef('');

  const [viewVehicle, setViewVehicle] = useState<VehicleAvailabilityRecord | null>(null);
  const [viewDriver, setViewDriver] = useState<Driver | null>(null);
  const [viewHelper, setViewHelper] = useState<Helper | null>(null);
  const canOpenUtilization = user?.role === 'Administrator' || user?.role === 'Operations';

  const openUtilizationSummary = (vehicle: VehicleAvailabilityRecord) => {
    setViewVehicle(null);
    const path = user?.role === 'Operations' ? '/operations/vmms-utilization' : '/admin/vmms-utilization';
    navigate(path, { state: { vehicleId: vehicle.id } });
  };

  // Only the latest request may fill the list, so a slow answer for an older page or search is dropped.
  // `quiet` (the background refresh) keeps the cards on screen and shows no error.
  const loadVehicles = useCallback((url: string, quiet: boolean) => {
    const request = ++vehicleRequest.current;
    return api.get<AvailabilityAnswer>(url)
      .then((response) => {
        if (request !== vehicleRequest.current) return;
        const answer = readAvailabilityPage(response.data, normalizeVehicle);
        setVehicles(answer.vehicles);
        setFleet(answer.fleet);
        setVehiclesTotal(answer.total);
        setVehicleGarages(answer.garages);
        setVehicleTypes(answer.types);
        setCodingUnchecked(Boolean(answer.codingUnchecked));
        // The server shows the last page when the list shrank under the one asked for
        if (answer.page !== null) setPage(answer.page);
        setVehiclesError(false);
      })
      .catch((error) => {
        if (quiet || request !== vehicleRequest.current) return;
        console.error('Failed to load vehicle availability', error);
        setVehiclesError(true);
      })
      .finally(() => { if (request === vehicleRequest.current) setVehiclesLoading(false); });
  }, []);

  // Typing waits a moment before asking the server again.
  useEffect(() => {
    const timer = window.setTimeout(() => setVehicleSearch(search), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (activeTab !== 'vehicles') return;
    const url = availabilityPageUrl({ page, pageSize: CARDS_PER_PAGE, search: vehicleSearch, status: statusFilter, garage: garageFilter, type: typeFilter });
    vehiclePageUrl.current = url;
    void loadVehicles(url, false);
  }, [activeTab, page, vehicleSearch, statusFilter, garageFilter, typeFilter, vehicleRetry, loadVehicles]);

  useEffect(() => {
    let mounted = true;
    setCrewAvailabilityError(false);

    api.get<ApiCrew[]>(`/bms/config/drivers?date=${encodeURIComponent(selectedDate)}`)
      .then((response) => {
        if (mounted) {
          const fetched = response.data.map(normalizeDriver);
          setDrivers(fetched);
        }
      })
      .catch((error) => {
        console.error('Failed to load drivers', error);
        if (mounted) {
          setDrivers([]);
          setCrewAvailabilityError(true);
        }
      });

    api.get<Helper[]>(`/bms/config/helpers?date=${encodeURIComponent(selectedDate)}`)
      .then((response) => {
        if (mounted) setHelpers((response.data ?? []).map(normalizeHelper));
      })
      .catch((error) => {
        console.error('Failed to load helpers', error);
        if (mounted) {
          setHelpers([]);
          setCrewAvailabilityError(true);
        }
      });

    return () => {
      mounted = false;
    };
  }, [vehicleRetry, selectedDate]);

  // Statuses change when a driver or helper files leave or an emergency (specs bms/0003, 0005), so refresh quietly.
  useEffect(() => {
    const refreshVehicles = () => {
      if (document.visibilityState !== 'visible' || activeTab !== 'vehicles') return;
      if (vehiclePageUrl.current) void loadVehicles(vehiclePageUrl.current, true);
    };
    const refreshCrew = () => {
      if (document.visibilityState !== 'visible') return;
      api.get<ApiCrew[]>(`/bms/config/drivers?date=${encodeURIComponent(selectedDate)}`).then((response) => setDrivers(response.data.map(normalizeDriver))).catch((error) => console.error('Failed to refresh drivers', error));
      api.get<Helper[]>(`/bms/config/helpers?date=${encodeURIComponent(selectedDate)}`).then((response) => setHelpers((response.data ?? []).map(normalizeHelper))).catch((error) => console.error('Failed to refresh helpers', error));
    };
    const refresh = () => { refreshVehicles(); refreshCrew(); };
    const vehicleTimer = window.setInterval(refreshVehicles, 5000);
    const crewTimer = window.setInterval(refreshCrew, 60000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(vehicleTimer);
      window.clearInterval(crewTimer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [activeTab, loadVehicles, selectedDate]);

  const activeFilters = activeTab === 'vehicles' ? VEHICLE_FILTERS : activeTab === 'helpers' ? HELPER_FILTERS : DRIVER_FILTERS;
  const searchPlaceholder = activeTab === 'vehicles'
    ? 'Search vehicles...'
    : activeTab === 'drivers'
      ? 'Search drivers...'
      : 'Search helpers...';

  // The server already searched and filtered the trucks by the same fields (spec bms/0032)
  const garageOptions = filterOptions(vehicleGarages);
  const typeOptions = filterOptions(vehicleTypes);

  const filteredDrivers = drivers.filter((driver) => {
    const query = search.toLowerCase();
    const matchesSearch = [
      driver.fullName,
      driver.contact,
      driver.email,
      driver.licenseNo,
      driver.licenseType,
    ].some(value => (value || '').toLowerCase().includes(query));
    const matchesStatus = statusFilter === 'All' || displayHelperStatus(driver.status) === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const filteredHelpers = helpers.filter((helper) => {
    const query = search.toLowerCase();
    const matchesSearch = [helper.fullName, helper.contact, helper.email ?? '']
      .some(value => value.toLowerCase().includes(query));
    const matchesStatus = statusFilter === 'All' || displayHelperStatus(helper.status) === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const filtered = activeTab === 'vehicles' ? vehicles : activeTab === 'drivers' ? filteredDrivers : filteredHelpers;
  // Trucks come a page at a time with the count of all matches; drivers and helpers are paged here
  const totalItems = activeTab === 'vehicles' ? vehiclesTotal : filtered.length;

  // Card pagination: the live refresh can shrink the list, so the page is clamped to what exists.
  const pageCount = Math.max(1, Math.ceil(totalItems / CARDS_PER_PAGE));
  const currentPage = Math.min(page, pageCount);
  const paginated = activeTab === 'vehicles' ? vehicles : filtered.slice((currentPage - 1) * CARDS_PER_PAGE, currentPage * CARDS_PER_PAGE);

  // A new tab, search or filter starts again from the first page.
  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, garageFilter, typeFilter, activeTab]);

  function handleTabChange(tab: ActiveTab) {
    setActiveTab(tab);
    setSearch('');
    setStatusFilter('All');
    setGarageFilter('All');
    setTypeFilter('All');
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={UserCheck}
        title="VEHICLE & TEAM AVAILABILITY"
        subtitle={<>Monitor vehicle status and <span className="font-medium text-[#d4a72c]">team availability in real time</span></>}
        subtitleClassName="mt-1 text-sm text-slate-500"
      />

      {/* Tabs and search, laid out like Services Offered */}
      <section className="space-y-6">
        <div className="inline-flex rounded-2xl border border-slate-200 bg-slate-100 p-1.5">
          <TabButton active={activeTab === 'vehicles'} label="Vehicles" onClick={() => handleTabChange('vehicles')} />
          <TabButton active={activeTab === 'drivers'} label="Drivers" onClick={() => handleTabChange('drivers')} />
          <TabButton active={activeTab === 'helpers'} label="Helpers" onClick={() => handleTabChange('helpers')} />
        </div>
        <div className="flex flex-col items-start justify-between gap-3 lg:flex-row lg:items-center">
          <label className="relative block w-full lg:max-w-md">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:ring-2 focus:ring-[#0a0f2e]/20"
            />
          </label>
          <div className="flex w-full flex-col gap-3 sm:flex-row sm:justify-end lg:w-auto">
            {activeTab !== 'vehicles' && (
              <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                <label id="availability-service-date-label" htmlFor="availability-service-date" className="whitespace-nowrap text-sm font-medium text-slate-700">Service date</label>
                <DatePicker
                  id="availability-service-date"
                  popover
                  required
                  ariaLabelledBy="availability-service-date-label"
                  value={selectedDate}
                  onChange={setSelectedDate}
                  placeholder="Select service date"
                  className="w-[210px] [&>button]:!h-[42px] [&>button]:!rounded-lg [&>button]:!border-slate-300 [&>button]:!bg-white [&>button]:!px-3 [&>button]:!text-sm [&>button]:!text-slate-900 [&>button]:focus:!border-[#1a1f6e] [&>button]:focus:!ring-2 [&>button]:focus:!ring-[#1a1f6e]/20"
                />
              </div>
            )}
            <FilterPanel
              activeCount={[statusFilter, ...(activeTab === 'vehicles' ? [garageFilter, typeFilter] : [])].filter(value => value !== 'All').length}
              onClear={() => { setStatusFilter('All'); setGarageFilter('All'); setTypeFilter('All'); }}
            >
              <FilterSection title="Status"><FilterChoice options={activeFilters as string[]} value={statusFilter} onChange={setStatusFilter} ariaLabel="Filter by status" /></FilterSection>
              {activeTab === 'vehicles' && <>
                <FilterSelect label="Garage" options={garageOptions} value={garageFilter} onChange={setGarageFilter} allLabel="All Garages" />
                <FilterSelect label="Truck type" options={typeOptions} value={typeFilter} onChange={setTypeFilter} allLabel="All Truck Types" />
              </>}
            </FilterPanel>
          </div>
        </div>
      </section>

      {crewAvailabilityError && activeTab !== 'vehicles' && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          Crew availability for this date could not be loaded. Retry to avoid relying on stale statuses.
          <button type="button" onClick={() => setVehicleRetry(value => value + 1)} className="ml-2 font-semibold underline">Retry</button>
        </div>
      )}

      {/* VMMMS is offline: the list is the last copy, and assigning waits for VMMMS (spec bms/0026) */}
      {activeTab === 'vehicles' && fleet.offline && !vehiclesLoading && !vehiclesError && (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <CloudOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            <span className="font-semibold">VMMMS offline{fleet.updatedAt ? `, last updated ${fleetUpdatedLabel(fleet.updatedAt)}` : ''}.</span>{' '}
            Truck statuses may be out of date. Trucks can't be assigned until VMMMS is back.
          </p>
        </div>
      )}

      {activeTab === 'vehicles' && codingUnchecked && !vehiclesLoading && !vehiclesError && (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>Number coding could not be checked, so some trucks shown as Available may be restricted right now.</p>
        </div>
      )}

      {/* Availability table */}
      <div>
        <div>
          {activeTab === 'vehicles' && (
            vehiclesLoading ? <VehicleGridSkeleton /> : vehiclesError ? (
              <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200/70 bg-white text-center shadow-sm">
                <AlertCircle className="h-8 w-8 text-rose-500" aria-hidden="true" />
                <p className="text-sm font-medium text-slate-800">Vehicle data could not be loaded.</p>
                <button type="button" onClick={() => { setVehiclesLoading(true); setVehicleRetry(value => value + 1); }} className="rounded-lg bg-[#1a1f6e] px-4 py-2 text-sm font-medium text-white">Retry</button>
              </div>
            ) : <VehicleGrid
              vehicles={paginated as VehicleAvailabilityRecord[]}
              onView={setViewVehicle}
            />
          )}
          {activeTab === 'drivers' && (
            <DriverGrid
              drivers={paginated as Driver[]}
              truckFor={driver => vehicles.find(vehicle => vehicle.driver?.id === driver.id) ?? null}
              onView={setViewDriver}
            />
          )}
          {activeTab === 'helpers' && (
            <HelperGrid
              helpers={paginated as Helper[]}
              truckFor={helper => vehicles.find(vehicle => vehicle.helpers?.some(member => member.id === helper.id)) ?? null}
              onView={setViewHelper}
            />
          )}
        </div>

        {totalItems > 0 && !(activeTab === 'vehicles' && (vehiclesLoading || vehiclesError)) && (
          <div className="mt-5">
            <CardPagination page={currentPage} pageSize={CARDS_PER_PAGE} totalItems={totalItems} itemLabel={activeTab} onPageChange={setPage} />
          </div>
        )}
      </div>

      {/* Modals */}
      <VehicleDetails
        vehicle={viewVehicle}
        onClose={() => setViewVehicle(null)}
        canOpenUtilization={canOpenUtilization}
        onUtilizationSummary={openUtilizationSummary}
      />
      <DriverDetails driver={viewDriver} truck={viewDriver ? vehicles.find(vehicle => vehicle.driver?.id === viewDriver.id) ?? null : null} onClose={() => setViewDriver(null)} />
      <HelperDetails helper={viewHelper} truck={viewHelper ? vehicles.find(vehicle => vehicle.helpers?.some(member => member.id === viewHelper.id)) ?? null : null} onClose={() => setViewHelper(null)} />
    </div>
  );
}

function TabButton({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-10 items-center rounded-xl px-4 py-2 text-sm font-semibold transition-all ${active ? 'bg-[#1a1f6e] text-white shadow-sm' : 'text-slate-600'}`}
    >
      {label}
    </button>
  );
}

const CARD_GRID = 'grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3';

/** Status pill in the same shape as the Active/Inactive pill on Services Offered. */
const STATUS_PILL: Record<DisplayVehicleStatus | CrewStatus, string> = {
  Available: 'border-emerald-300 bg-emerald-50 text-emerald-700',
  Unavailable: 'border-rose-300 bg-rose-50 text-rose-700',
  Assigned: 'border-sky-300 bg-sky-50 text-sky-700',
  'In Transit': 'border-slate-400 bg-slate-100 text-slate-700',
  'On Duty': 'border-sky-300 bg-sky-50 text-sky-700',
  'Under Maintenance': 'border-amber-300 bg-amber-50 text-amber-700',
  'Under Repair': 'border-rose-300 bg-rose-50 text-rose-700',
  'Off Duty': 'border-rose-300 bg-rose-50 text-rose-700',
  'On Leave': 'border-purple-300 bg-purple-50 text-purple-700',
};

function StatusPill({ status }: { status: DisplayVehicleStatus | CrewStatus }) {
  return <span className={`whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium uppercase tracking-wide ${STATUS_PILL[status]}`}>{status}</span>;
}

type CardDetail = { label: string; value: ReactNode; muted?: boolean };

/** Services Offered card style: header (icon, name, status), labelled details, then the actions. */
function AvailabilityCard({ badge, title, status, subtitle, details, onView }: {
  badge: ReactNode;
  title: string;
  status: DisplayVehicleStatus | CrewStatus;
  subtitle: string;
  details: CardDetail[];
  onView: () => void;
}) {
  return (
    <article tabIndex={0} className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-[#1a1f6e] hover:shadow-lg hover:shadow-[#1a1f6e]/15 focus-visible:-translate-y-0.5 focus-visible:border-[#1a1f6e] focus-visible:shadow-lg focus-visible:shadow-[#1a1f6e]/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/20">
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#eef0fa] text-sm font-semibold text-[#1a1f6e] transition-colors group-hover:bg-[#1a1f6e] group-hover:text-[#e8b800] group-focus-visible:bg-[#1a1f6e] group-focus-visible:text-[#e8b800]">
          {badge}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-base font-medium text-slate-900">{title}</h3>
          <p className="mt-0.5 break-words text-sm text-slate-600">{subtitle}</p>
        </div>
        <StatusPill status={status} />
        <CardActions title={title} onView={onView} />
      </div>

      <dl className="mt-4 flex-1 space-y-1.5 border-t border-slate-100 pt-3">
        {details.map(detail => (
          <div key={detail.label} className="grid grid-cols-[84px_minmax(0,1fr)] gap-3 text-sm">
            <dt className="text-slate-500">{detail.label}</dt>
            <dd className={`min-w-0 break-words ${detail.muted ? 'text-slate-400' : 'font-medium text-slate-900'}`}>{detail.value}</dd>
          </div>
        ))}
      </dl>

    </article>
  );
}

/** Cards are view-only here; drivers and helpers are added, edited and deleted in Team Management. */
function CardActions({ title, onView }: { title: string; onView: () => void }) {
  return (
    <button type="button" onClick={onView} aria-label={`View ${title}`} title="View details" className="-mr-2 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#070b45] transition hover:bg-[#f1f5f9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/30">
      <Eye size={18} strokeWidth={2.2} aria-hidden="true" />
    </button>
  );
}

function EmptyCards({ message }: { message: string }) {
  return (
    <div className="flex min-h-48 flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-5 text-center">
      <Search size={22} className="mb-2 text-slate-400" aria-hidden="true" />
      <p className="text-sm text-slate-600">{message}</p>
    </div>
  );
}

const notRecorded = (value?: string | null, empty = 'Not recorded'): CardDetail['value'] => value || empty;

function VehicleGrid({
  vehicles,
  onView,
}: {
  vehicles: VehicleAvailabilityRecord[];
  onView: (vehicle: VehicleAvailabilityRecord) => void;
}) {
  if (!vehicles.length) return <EmptyCards message="No vehicles found. Try another filter or search term." />;
  return (
    <div className={CARD_GRID}>
      {vehicles.map(vehicle => {
        const status = getDisplayVehicleStatus(vehicle);
        const VehicleIcon = /van|l300/i.test(vehicle.truckTypeId || vehicle.type || '') ? BusFront : Truck;
        const capacity = vehicle.capacityKg != null ? `${vehicle.capacityKg.toLocaleString()} kg` : vehicle.capacity || '';
        const model = fullVehicleModel(vehicle);
        const crew = status === 'Assigned' || status === 'In Transit' ? [vehicle.driver?.name, ...(vehicle.helpers ?? []).map(helper => helper.name)].filter(Boolean).join(', ') : '';
        const type = vehicle.truckTypeId || vehicle.type;
        return (
          <AvailabilityCard
            key={vehicle.id}
            badge={<VehicleIcon size={22} aria-hidden="true" />}
            title={vehicle.plate}
            status={status}
            subtitle={[model !== '-' ? model : '', vehicle.year || ''].filter(Boolean).join(' · ') || 'Model not recorded'}
            details={[
              { label: 'Type', value: notRecorded(type), muted: !type },
              { label: 'Capacity', value: notRecorded(capacity), muted: !capacity },
              { label: 'Garage', value: notRecorded(vehicle.garage), muted: !vehicle.garage },
              { label: 'Crew', value: crew || 'No crew assigned', muted: !crew },
            ]}
            onView={() => onView(vehicle)}
          />
        );
      })}
    </div>
  );
}

function VehicleGridSkeleton() {
  return <div className={CARD_GRID} aria-label="Loading">
    {Array.from({ length: 6 }, (_, index) => <div key={index} className="animate-pulse rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex gap-3"><div className="h-11 w-11 shrink-0 rounded-xl bg-slate-100" /><div className="min-w-0 flex-1 space-y-2 pt-1"><div className="h-4 w-2/3 rounded bg-slate-100" /><div className="h-3 w-1/2 rounded bg-slate-100" /></div></div>
      <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">{Array.from({ length: 3 }, (_, i) => <div key={i} className="h-3 w-4/5 rounded bg-slate-100" />)}</div>
    </div>)}
  </div>;
}

/** License expiry date, flagged when it has expired or expires within 30 days. */
function LicenseExpiry({ value }: { value?: string | null }) {
  const status = getLicenseExpiryStatus(value);
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="tabular-nums">{formatDriverModalDate(value)}</span>
      {(status === 'Expired' || status === 'Expiring soon') && (
        <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${status === 'Expired' ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-amber-300 bg-amber-50 text-amber-700'}`}>{status}</span>
      )}
    </span>
  );
}

function DriverGrid({
  drivers,
  truckFor,
  onView,
}: {
  drivers: Driver[];
  /** The vehicle this driver is currently assigned to, if any. */
  truckFor: (driver: Driver) => VehicleAvailabilityRecord | null;
  onView: (driver: Driver) => void;
}) {
  if (!drivers.length) return <EmptyCards message="No drivers found. Try another status or search term. Drivers appear once they have a BMS account; edit their details in Team Management." />;
  return (
    <div className={CARD_GRID}>
      {drivers.map(driver => {
        const truck = truckFor(driver);
        const contact = formatContactForDisplay(driver.contact);
        const plate = truck ? truck.plate || truck.plateNumber : '';
        return (
          <AvailabilityCard
            key={driver.id}
            badge={getInitials(driver.fullName) || <UserCheck size={20} aria-hidden="true" />}
            title={driver.fullName}
            status={displayHelperStatus(driver.status)}
            subtitle={driver.licenseType ? `Driver · ${driver.licenseType}` : 'Driver'}
            details={[
              ...(driver.leaveUntil ? [{ label: 'On leave until', value: formatDriverModalDate(driver.leaveUntil) }] : []),
              { label: 'Available days', value: availableDaysText(driver.availabilityWeekdays, driver.availabilityIsSet), muted: !driver.availabilityIsSet },
              ...(driver.availabilityIsSet && driver.availabilityReason ? [{ label: 'Selected date', value: driver.availabilityReason }] : []),
              { label: 'Contact', value: notRecorded(contact), muted: !contact },
              { label: 'License', value: driver.licenseExpiry ? <LicenseExpiry value={driver.licenseExpiry} /> : 'Not recorded', muted: !driver.licenseExpiry },
              { label: 'Truck', value: plate || 'No truck assigned', muted: !plate },
            ]}
            onView={() => onView(driver)}
          />
        );
      })}
    </div>
  );
}

function HelperGrid({
  helpers,
  truckFor,
  onView,
}: {
  helpers: Helper[];
  /** The vehicle this helper is currently assigned to, if any. */
  truckFor: (helper: Helper) => VehicleAvailabilityRecord | null;
  onView: (helper: Helper) => void;
}) {
  if (!helpers.length) return <EmptyCards message="No helpers found. Try another status or search term. Helpers appear once they have a BMS account; edit their details in Team Management." />;
  return (
    <div className={CARD_GRID}>
      {helpers.map(helper => {
        const contact = formatContactForDisplay(helper.contact);
        const truck = truckFor(helper);
        const plate = truck ? truck.plate || truck.plateNumber : '';
        return (
          <AvailabilityCard
            key={helper.id}
            badge={getInitials(helper.fullName) || <UserCheck size={20} aria-hidden="true" />}
            title={helper.fullName}
            status={displayHelperStatus(helper.status)}
            subtitle="Helper"
            details={[
              ...(helper.leaveUntil ? [{ label: 'On leave until', value: formatDriverModalDate(helper.leaveUntil) }] : []),
              { label: 'Available days', value: availableDaysText(helper.availabilityWeekdays, helper.availabilityIsSet), muted: !helper.availabilityIsSet },
              ...(helper.availabilityIsSet && helper.availabilityReason ? [{ label: 'Selected date', value: helper.availabilityReason }] : []),
              { label: 'Contact', value: notRecorded(contact), muted: !contact },
              { label: 'Truck', value: plate || 'No truck assigned', muted: !plate },
            ]}
            onView={() => onView(helper)}
          />
        );
      })}
    </div>
  );
}

const VEHICLE_TABS = [['crew', 'Vehicle & Crew'], ['repair', 'Maintenance & Repair Status'], ['schedule', 'Upcoming Schedule']] as const;

function VehicleDetails({
  vehicle,
  onClose,
  canOpenUtilization,
  onUtilizationSummary,
}: {
  vehicle: VehicleAvailabilityRecord | null;
  onClose: () => void;
  canOpenUtilization: boolean;
  onUtilizationSummary: (vehicle: VehicleAvailabilityRecord) => void;
}) {
  const [details, setDetails] = useState<VehicleAvailabilityRecord | null>(vehicle);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!vehicle) { setDetails(null); return; }
    let active = true;
    setDetails(vehicle);
    setLoading(true);
    setFailed(false);
    api.get<VehicleAvailabilityRecord>(`/bms/config/vehicles/availability/${encodeURIComponent(vehicle.id)}/details`)
      .then(({ data }) => { if (active) setDetails({ ...normalizeVehicle(data), numberCoding: vehicle.numberCoding }); })
      .catch((error) => { console.error('Failed to load vehicle details', error); if (active) setFailed(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [vehicle?.id, retry]);

  const status = details ? getDisplayVehicleStatus(details) : 'Available';
  const isVan = /van|l300/i.test(details?.truckTypeId || details?.type || '');
  const VehicleIcon = isVan ? BusFront : Truck;
  const capacity = details?.capacityKg != null ? `${details.capacityKg.toLocaleString()} kg` : details?.capacity || '-';
  const helperCount = details?.requiredHelpersMin === details?.requiredHelpersMax
    ? String(details?.requiredHelpersMax || details?.requiredHelpers || 1)
    : `${details?.requiredHelpersMin} to ${details?.requiredHelpersMax}`;

  const outOfService = status === 'Under Maintenance' || status === 'Under Repair';
  const modelName = details ? fullVehicleModel(details) : '-';
  const modelAndYear = [modelName !== '-' ? modelName : '', details?.year || ''].filter(Boolean).join(' · ');
  const crew = details ? [...(details.driver ? [{ member: details.driver, role: 'Driver' }] : []), ...(details.helpers ?? []).map(member => ({ member, role: 'Helper' }))] : [];
  const upcoming = !outOfService ? details?.upcomingSchedule ?? [] : [];

  return <Dialog open={!!vehicle} onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent hideCloseButton aria-describedby={undefined} className="!flex !flex-col w-[calc(100%-2rem)] max-w-[760px] max-h-[calc(100dvh-2rem)] min-h-0 overflow-hidden rounded-2xl border-0 bg-white p-0 gap-0 shadow-xl">
      <ModalHeader title="Vehicle details" subtitle={details?.plate || vehicle?.plate || undefined} closeLabel="Close vehicle details" />

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-[#f1f4fa] p-4">
        {loading && <div className="rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-500">Loading latest vehicle details…</div>}
        {failed && <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><span>Vehicle details could not be refreshed.</span><button type="button" onClick={() => setRetry(value => value + 1)} className="font-medium underline">Retry</button></div>}
        {details && <>
          {/* Summary: which vehicle this is, its status, and the three facts dispatch checks first. */}
          <section className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-xl bg-[#1a1f6e] text-[#e8b800]"><VehicleIcon className="h-6 w-6" aria-hidden="true" /></span>
                <div className="min-w-0">
                  <p className="break-words text-lg font-semibold text-slate-900">{details.plate || 'No plate recorded'}</p>
                  <p className="break-words text-sm text-slate-600">{[modelAndYear, details.alias].filter(Boolean).join(' · ') || 'Model not recorded'}</p>
                </div>
              </div>
              <StatusPill status={status} />
            </div>
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <VehicleStat label="Type" value={details.truckTypeId || details.type} />
              <VehicleStat label="Capacity" value={capacity} />
              <VehicleStat label="Required helpers" value={helperCount} />
            </div>
            {/* BMS never edits trucks: VMMMS owns them (spec bms/0026) */}
            <p className="mt-3 flex items-start gap-2 rounded-lg bg-[#eef0fa] px-3 py-2 text-xs text-[#1a1f6e]">
              <Info className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span><span className="font-semibold">Managed in VMMMS.</span> The plate, model, capacity, garage and status are changed in VMMMS.</span>
            </p>
          </section>

          {/* Keyed by vehicle, so each one opens on the first tab. All panels stay mounted (hidden
              when inactive), so switching tabs never refetches. */}
          <DetailTabs key={details.id} label="Vehicle detail sections" tabs={VEHICLE_TABS}>

            <Tabs.Content value="crew" forceMount className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2 data-[state=inactive]:hidden">
              <section className="min-w-0 rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
                <VehicleModalSectionTitle>Vehicle information</VehicleModalSectionTitle>
                <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-4">
                  <VehicleModalField label="Brand & model" value={modelName} />
                  <VehicleModalField label="Year" value={details.year} />
                  <VehicleModalField label="Size (L x H x W)" value={details.dimensions} />
                  <VehicleModalField label="Garage" value={details.garage} />
                </div>
              </section>

              <section className="min-w-0 rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
                <VehicleModalSectionTitle>Assigned crew</VehicleModalSectionTitle>
                {crew.length > 0 ? <ul className="mt-3 space-y-2.5">
                  {crew.map(({ member, role }) => <li key={`${role}-${member.id}`}><VehicleCrewRole member={member} role={role} /></li>)}
                </ul> : <p className="mt-3 flex items-center gap-2 text-sm text-slate-500"><UserRoundX className="h-4 w-4" aria-hidden="true" />No crew assigned</p>}
              </section>
            </Tabs.Content>

            <Tabs.Content value="repair" forceMount className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2 data-[state=inactive]:hidden">
              {status === 'Assigned' || status === 'In Transit' ? <section className="min-w-0 rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
                <VehicleModalSectionTitle>Current assignment</VehicleModalSectionTitle>
                {details.currentAssignment ? <>
                  <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-4">
                    <VehicleModalField label="Booking" value={details.currentAssignment.bookingNumber} />
                    <VehicleModalField label="Job order" value={details.currentAssignment.jobOrderNumber} />
                    <VehicleModalField label="Service" value={details.currentAssignment.service} />
                    <VehicleModalField label="Schedule" value={formatAssignmentSchedule(details.currentAssignment)} />
                  </div>
                  <div className="mt-4 flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2.5 text-sm text-blue-800"><MapPinned className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><span>{details.currentAssignment.route || 'Route not recorded'}</span></div>
                </> : <p className="mt-3 text-sm text-slate-500">Assignment details are not available.</p>}
              </section> : outOfService ? <section className="min-w-0 rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
                <VehicleModalSectionTitle>Maintenance</VehicleModalSectionTitle>
                <div className={`mt-3 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm ${status === 'Under Maintenance' ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-rose-300 bg-rose-50 text-rose-800'}`}>
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>This vehicle can’t be assigned until {status === 'Under Maintenance' ? 'maintenance' : 'repair'} is done.</span>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-x-5 gap-y-4">
                  <VehicleModalField label="Reason" value={details.statusDetails?.reason} />
                  <VehicleModalField label="Since" value={details.statusDetails?.since} />
                  <VehicleModalField label="Expected back" value={details.statusDetails?.expectedBack} />
                  <VehicleModalField label="Remarks" value={details.statusDetails?.remarks} />
                </div>
              </section> : status === 'Unavailable' ? <section className="min-w-0 rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
                <VehicleModalSectionTitle>Number coding</VehicleModalSectionTitle>
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2.5 text-sm text-rose-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Number coding restricts this vehicle right now.</span>
                </div>
              </section> : <section className="min-w-0 rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
                <VehicleModalSectionTitle>Current assignment</VehicleModalSectionTitle>
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Not assigned right now. This vehicle is free for new bookings.</span>
                </div>
              </section>}

              {/* Spec bms/0057: the repair VRMS is running on this truck */}
              <section className="min-w-0 rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
                <VehicleModalSectionTitle>Repair</VehicleModalSectionTitle>
                <div className="mt-3"><RepairPanel vehicleId={details.id} /></div>
              </section>
            </Tabs.Content>

            <Tabs.Content value="schedule" forceMount className="data-[state=inactive]:hidden">
              <section className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <VehicleModalSectionTitle>Upcoming schedule</VehicleModalSectionTitle>
                  {upcoming.length > 0 && <span className="rounded-full bg-[#1a1f6e]/5 px-2 py-0.5 text-xs font-semibold text-[#1a1f6e]">{upcoming.length}</span>}
                </div>
                {upcoming.length > 0 ? <ul className="mt-3 divide-y divide-slate-100">
                  {upcoming.map((entry, index) => <li key={`${entry.bookingNumber}-${index}`} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                    <div className="w-[92px] shrink-0"><p className="text-sm font-semibold text-[#1a1f6e]">{entry.date || '-'}</p><p className="text-xs text-slate-500">{entry.time || '-'}</p></div>
                    <p className="min-w-0 flex-1 truncate font-mono text-sm font-medium text-slate-900">{entry.bookingNumber}</p>
                    {entry.locationCode && <span className="shrink-0 rounded-full border border-slate-300 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">{entry.locationCode}</span>}
                  </li>)}
                </ul> : <div className="mt-3 text-center">
                  <CalendarDays className="mx-auto mb-2 h-6 w-6 text-slate-300" aria-hidden="true" />
                  <p className="text-sm font-medium text-slate-800">No upcoming bookings</p>
                  <p className="mt-1 text-xs text-slate-500">{outOfService ? 'Bookings can’t be scheduled on this vehicle for now.' : 'No upcoming bookings are scheduled for this vehicle.'}</p>
                </div>}
              </section>
            </Tabs.Content>
          </DetailTabs>
        </>}
      </div>
      <div className="flex shrink-0 justify-end gap-2 border-t border-slate-200 bg-white px-4 py-3">
        {canOpenUtilization && vehicle && (
          <button
            type="button"
            onClick={() => onUtilizationSummary(vehicle)}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1a1f6e] px-4 text-sm font-medium text-white hover:bg-[#111652] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/30"
          >
            <Gauge size={16} aria-hidden="true" />
            Utilization Summary
          </button>
        )}
        <button type="button" onClick={onClose} className="h-10 rounded-lg border border-slate-300 bg-white px-5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/30">Close</button>
      </div>
    </DialogContent>
  </Dialog>;
}

function VehicleStat({ label, value }: { label: string; value: string | number | null | undefined }) {
  const empty = value == null || value === '' || value === '-';
  return <div className="min-w-0 rounded-xl bg-[#f1f4fa] px-3 py-2.5">
    <p className="text-xs font-medium text-slate-500">{label}</p>
    <p className={`mt-0.5 truncate text-[15px] ${empty ? 'font-normal text-slate-400' : 'font-semibold text-[#0b0f4a]'}`}>{empty ? 'Not recorded' : value}</p>
  </div>;
}

function VehicleModalSectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#1a1f6e]"><span aria-hidden="true" className="h-4 w-[3px] rounded-full bg-[#e8b800]" />{children}</h3>;
}

function VehicleModalField({ label, value }: { label: string; value: string | number | null | undefined }) {
  const empty = value == null || value === '' || value === '-';
  return <div className="min-w-0"><p className="text-sm text-slate-600">{label}</p><p className={`mt-0.5 break-words text-sm ${empty ? 'font-normal text-slate-500' : 'font-medium text-slate-900'}`}>{empty ? '-' : value}</p></div>;
}

function VehicleCrewRole({ member, role }: { member: VehicleCrewMember; role: string }) {
  return <div className="flex items-center gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-sm font-medium text-[#1a1f6e]">{getInitials(member.name)}</span><div className="min-w-0"><p className="truncate text-sm font-medium text-slate-900">{member.name}</p><p className="text-sm text-slate-500">{role}</p></div></div>;
}

function formatAssignmentSchedule(assignment: NonNullable<VehicleAvailabilityRecord['currentAssignment']>) {
  const date = assignment.date || '-';
  const start = assignment.startTime || '';
  const end = assignment.endTime || '';
  return `${date}${start ? ` · ${start}${end ? ` to ${end}` : ''}` : ''}`;
}

/**
 * Sub-tabs of the vehicle, driver and helper details modals. The first tab opens by default; give it
 * a `key` per record so each one starts there.
 */
function DetailTabs({ label, tabs, children }: { label: string; tabs: ReadonlyArray<readonly [string, string]>; children: ReactNode }) {
  return <Tabs.Root defaultValue={tabs[0][0]} className="space-y-3">
    <Tabs.List aria-label={label} className="grid auto-cols-fr grid-flow-col border-b border-slate-200">
      {tabs.map(([value, text]) => <Tabs.Trigger key={value} value={value} className="-mb-px border-b-[3px] border-transparent px-2 py-2.5 text-sm font-semibold text-slate-500 hover:text-[#1a1f6e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1a1f6e]/30 data-[state=active]:border-[#e8b800] data-[state=active]:text-[#1a1f6e]">{text}</Tabs.Trigger>)}
    </Tabs.List>
    {children}
  </Tabs.Root>;
}

const CREW_TAB_PAIR = 'grid grid-cols-1 items-start gap-3 sm:grid-cols-2';
const HELPER_TABS = [['contact', 'Contact'], ['availability', 'Availability'], ['truck', 'Assigned Truck']] as const;
const DRIVER_TABS = [HELPER_TABS[0], HELPER_TABS[1], ['license', 'License'], HELPER_TABS[2]] as const;

/**
 * Shared layout for the Driver and Helper details modals (redesigned in spec bms/0018), matching the
 * Vehicle details modal: a summary card, the leave notice when there is
 * one, then the detail sections in sub-tabs (spec bms/0017, item 16).
 */
function CrewDetailsDialog({ open, onClose, title, name, initials, subtitle, status, leaveUntil, children }: {
  open: boolean;
  onClose: () => void;
  title: string;
  name: string;
  initials: string;
  subtitle: string;
  status: CrewStatus;
  leaveUntil?: string;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={next => { if (!next) onClose(); }}>
      <DialogContent hideCloseButton aria-describedby={undefined} className="!flex !flex-col w-[calc(100%-2rem)] max-w-[760px] max-h-[calc(100dvh-2rem)] min-h-0 overflow-hidden rounded-2xl border-0 bg-white p-0 gap-0 shadow-xl">
        <ModalHeader title={title} closeLabel={`Close ${title.toLowerCase()}`} />

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-[#f1f4fa] p-4">
          <section className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-[#1a1f6e] text-base font-semibold text-[#e8b800]">{initials || <User className="h-6 w-6" aria-hidden="true" />}</span>
                <div className="min-w-0">
                  <p className="break-words text-lg font-semibold text-slate-900">{name}</p>
                  <p className="break-words text-sm text-slate-600">{subtitle}</p>
                </div>
              </div>
              <StatusPill status={status} />
            </div>
          </section>
          {leaveUntil && <p className="flex items-start gap-2 rounded-xl border border-purple-200 bg-purple-50 px-4 py-3 text-sm text-purple-800"><CalendarDays className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><span>On leave until <span className="font-semibold">{formatDriverModalDate(leaveUntil)}</span>. They can’t be assigned to trips until then.</span></p>}
          {children}
        </div>

        <div className="flex shrink-0 justify-end border-t border-slate-200 bg-white px-4 py-3">
          <button type="button" onClick={onClose} className="h-10 rounded-lg border border-slate-300 bg-white px-5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/30">Close</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Initials come from the name; BMS stores none (spec bms/0012). */
function crewInitials(member: { fullName?: string } | null) {
  return member?.fullName ? getInitials(member.fullName) : '';
}

const phone = (value?: string | null) => (value ? formatContactForDisplay(value) : '');

function CrewSection({ title, children }: { title: string; children: ReactNode }) {
  return <section className="min-w-0 rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
    <VehicleModalSectionTitle>{title}</VehicleModalSectionTitle>
    <div className="mt-2">{children}</div>
  </section>;
}

function CrewAvailabilitySection({ weekdays, isSet }: { weekdays?: CrewWeeklyAvailability; isSet?: boolean }) {
  return <CrewSection title="Weekly availability">
    {!isSet || !weekdays ? (
      <p className="py-2.5 text-sm text-slate-500">No weekly availability has been set.</p>
    ) : (
      <div className="flex flex-wrap gap-2">
        {WEEKDAY_LABELS.map(([weekday, label]) => (
          <span
            key={weekday}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium ${
              weekdays[weekday]
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-slate-200 bg-slate-50 text-slate-500'
            }`}
          >
            {label}: {weekdays[weekday] ? 'Available' : 'Unavailable'}
          </span>
        ))}
      </div>
    )}
  </CrewSection>;
}

/** The truck the driver or helper is on now, from the same vehicle list the cards use. */
function CrewTruckSection({ truck }: { truck: VehicleAvailabilityRecord | null }) {
  return <CrewSection title="Assigned truck">
    {truck ? <>
      <DriverContactRow label="Plate" value={truck.plate} />
      <DriverContactRow label="Model" value={fullVehicleModel(truck) !== '-' ? fullVehicleModel(truck) : ''} />
      <DriverContactRow label="Garage" value={truck.garage} last />
    </> : <p className="flex items-center gap-2 py-2.5 text-sm text-slate-500"><Truck className="h-4 w-4" aria-hidden="true" />No truck assigned</p>}
  </CrewSection>;
}

function DriverDetails({ driver, truck, onClose }: { driver: Driver | null; truck: VehicleAvailabilityRecord | null; onClose: () => void }) {
  return (
    <CrewDetailsDialog
      open={!!driver}
      onClose={onClose}
      title="Driver details"
      name={driver?.fullName ?? ''}
      initials={crewInitials(driver)}
      subtitle="Driver"
      status={displayHelperStatus(driver?.status)}
      leaveUntil={driver?.leaveUntil}
    >
      {driver && <DetailTabs key={driver.id} label="Driver detail sections" tabs={DRIVER_TABS}>
        <Tabs.Content value="contact" forceMount className={`${CREW_TAB_PAIR} data-[state=inactive]:hidden`}>
          <CrewSection title="Contact details">
            <DriverContactRow label="Contact number" value={phone(driver.contact)} />
            <DriverContactRow label="Email" value={driver.email} />
            <DriverContactRow label="Address" value={driver.address} last />
          </CrewSection>
          <CrewSection title="Emergency contact">
            <DriverContactRow label="Name" value={driver.emergencyName} />
            <DriverContactRow label="Contact number" value={phone(driver.emergencyContact)} last />
          </CrewSection>
        </Tabs.Content>
        <Tabs.Content value="availability" forceMount className="data-[state=inactive]:hidden">
          <CrewAvailabilitySection weekdays={driver.availabilityWeekdays} isSet={driver.availabilityIsSet} />
        </Tabs.Content>
        <Tabs.Content value="license" forceMount className="data-[state=inactive]:hidden">
          <CrewSection title="License">
            <DriverContactRow label="License no." value={driver.licenseNo} />
            <DriverContactRow label="License type" value={driver.licenseType} />
            <DriverContactRow label="Expiry" value={driver.licenseExpiry ? formatDriverModalDate(driver.licenseExpiry) : ''} last />
          </CrewSection>
        </Tabs.Content>
        <Tabs.Content value="truck" forceMount className="data-[state=inactive]:hidden">
          <CrewTruckSection truck={truck} />
        </Tabs.Content>
      </DetailTabs>}
    </CrewDetailsDialog>
  );
}

function DriverContactRow({ label, value, last = false }: { label: string; value: string | null | undefined; last?: boolean }) {
  const empty = !value || value === '-';
  return <div className={`flex items-start justify-between gap-3.5 py-2.5 ${last ? '' : 'border-b border-slate-100'}`}><span className="shrink-0 text-sm text-slate-600">{label}</span><span className={`max-w-[68%] break-words text-right text-[15px] ${empty ? 'font-normal text-slate-400' : 'font-medium text-slate-900'}`}>{empty ? 'Not recorded' : value}</span></div>;
}

function formatDriverModalDate(value?: string | null) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not recorded';
  return new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', year: 'numeric' }).format(date);
}

export function getLicenseExpiryStatus(value?: string | null): 'Valid' | 'Expiring soon' | 'Expired' | null {
  if (!value) return null;
  const expiry = new Date(value);
  if (Number.isNaN(expiry.getTime())) return null;
  const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' });
  const toManilaDay = (date: Date) => {
    const parts = formatter.formatToParts(date);
    const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find(item => item.type === type)?.value || 0);
    return Date.UTC(part('year'), part('month') - 1, part('day'));
  };
  const daysUntilExpiry = Math.floor((toManilaDay(expiry) - toManilaDay(new Date())) / 86_400_000);
  if (daysUntilExpiry < 0) return 'Expired';
  if (daysUntilExpiry <= 30) return 'Expiring soon';
  return 'Valid';
}

function HelperDetails({ helper, truck, onClose }: { helper: Helper | null; truck: VehicleAvailabilityRecord | null; onClose: () => void }) {
  return (
    <CrewDetailsDialog
      open={!!helper}
      onClose={onClose}
      title="Helper details"
      name={helper?.fullName ?? ''}
      initials={crewInitials(helper)}
      subtitle="Helper"
      status={displayHelperStatus(helper?.status)}
      leaveUntil={helper?.leaveUntil}
    >
      {helper && <DetailTabs key={helper.id} label="Helper detail sections" tabs={HELPER_TABS}>
        <Tabs.Content value="contact" forceMount className={`${CREW_TAB_PAIR} data-[state=inactive]:hidden`}>
          <CrewSection title="Contact details">
            <DriverContactRow label="Contact number" value={phone(helper.contact)} />
            <DriverContactRow label="Email" value={helper.email} last />
          </CrewSection>
          <CrewSection title="Emergency contact">
            <DriverContactRow label="Name" value={helper.emergencyName} />
            <DriverContactRow label="Contact number" value={phone(helper.emergencyContact)} last />
          </CrewSection>
        </Tabs.Content>
        <Tabs.Content value="availability" forceMount className="data-[state=inactive]:hidden">
          <CrewAvailabilitySection weekdays={helper.availabilityWeekdays} isSet={helper.availabilityIsSet} />
        </Tabs.Content>
        <Tabs.Content value="truck" forceMount className="data-[state=inactive]:hidden">
          <CrewTruckSection truck={truck} />
        </Tabs.Content>
      </DetailTabs>}
    </CrewDetailsDialog>
  );
}
