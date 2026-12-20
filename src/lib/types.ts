export type UserRole = 'Administrator' | 'Operations' | 'Customer Service';
export type UserStatus = 'Active' | 'Pending' | 'Inactive' | 'Deactivated';

export interface User {
  id: string;
  fullName: string;
  username: string;
  password?: string;
  email: string;
  contact: string;
  profilePicture?: string | null;
  deletionRequestStatus?: string;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
  initials: string;
}

export interface UserActivityLog {
  id: string;
  action: string;
  type?: string;
  deviceInfo?: string | null;
  location?: string | null;
  ipAddress?: string | null;
  createdAt: string;
}

export type BookingStatus =
  | 'For Plotting'
  | 'Confirmed'
  | 'Scheduled'
  | 'Assigned'
  | 'Needs Reschedule'
  | 'For Verification'
  | 'Rescheduled'
  | 'Completed'
  | 'Cancelled'
  | 'Discrepancy';

export interface BookingItem {
  id: string;
  name: string;
  qty: number;
  desc: string;
  category: string;
}

export interface Booking {
    id: string;
    version?: number;
  bookingId?: string;
  bookingNo?: string;
  client: string;
  address: string;
  service: string;
  date: string;
  status: BookingStatus;
  rescheduleApprovalRequired?: boolean;
  amount: string | number;
  /** Amount the client paid before the trip; deducted from the balance in Post-Service. */
  downpayment?: string | number | null;
  remainingBalance?: number | null;
  discrepancyNote?: string;
  flagged?: boolean;
  amountCashCod?: string;
  amountOnline?: string;
  paymentStatus?: string;
  totalAmount?: string;
  specialInstructions?: string;
  opsRemarks?: string;
  createdAt?: string;
  archivedAt?: string | null;
  archiveBusinessDate?: string | null;
  archivedBy?: string | null;
  // Extended booking details
  fullName?: string;
  contact?: string;
  email?: string;
  deliveryLocation?: string;
  pickupAddress?: string;
  deliveryAddress?: string;
  pickupLandmark?: string;
  deliveryLandmark?: string;
  moveDate?: string;
  preferredTime?: string;
  time?: string;
  pickupTime?: string;
  dispatchTime?: string;
  vehicleId?: string | null;
  driverId?: string | null;
  helperIds?: string[];
  assignedDriverName?: string;
  estimatedItems?: number;
  itemDetails?: string;
  bookingItems?: BookingItem[];
  servicesAvailed?: string[];
  protectiveMaterials?: string[];
  /** What the new booking form sends: one entry per material with its quantity (spec bms/0065). */
  protectiveMaterialLines?: { id: string; name: string; unitPrice: number; quantity: number }[];
  /** `cashCharge`: what paying in cash added for that service (spec bms/0013). */
  additionalServicesAvailed?: { name: string; price: string; cashCharge?: number }[];
  additionalMaterials?: string[] | string | null;
  arrivalTime?: string | null;
  arrivalStatus?: string | null;
  amountPaid?: number | string | null;
  issueReported?: boolean | null;
  issueDetails?: string | null;
  completionNotes?: string | null;
  hasInsurance?: boolean;
  permitRequired?: boolean;
  paymentMethod?: string;
  requestedPaymentMethod?: string;
  deliveryType?: 'Inhouse' | 'Subcon';
  garage?: string;
  notes?: string;
  serviceType?: string;
  deliveryCategory?: string;
    selectedTruck?: {
      id: string;
      name: string;
      rate: number;
      truckTypeId: string;
      locationCode: string;
    } | null;
}

export type JobOrderStatus = 'Pending' | 'Distributed';

export interface JobOrder {
  id: string;
  jobOrderNo?: string;
  bookingId: string;
  bookingNo?: string;
  client: string;
  serviceDate: string;
  truck: string;
  team: string;
  status: JobOrderStatus;
  generated: string;
  amountCashCod: string;
  amountOnline: string;
  paymentStatus: string;
  totalAmount: string;
  specialInstructions?: string;
  opsRemarks?: string;
}

export type VehicleStatus = 'Available' | 'In Transit' | 'Under Maintenance' | 'Under Repair';

export interface Vehicle {
  id: string;
  plate: string;
  plateNumber?: string;
  alias: string;
  brand: string;
  model: string;
  type: string;
  truckTypeId?: string | null;
  year: number;
  capacity: string;
  color: string;
  fuel: string;
  status: VehicleStatus;
  requiredHelpers: number;
  mileage: number;
  lastMaintenance: string;
  nextMaintenance: string;
  driverId: string | null;
  isAssigned?: boolean;
  /** Its driver has started the trip in the mobile app (spec bms/0050). */
  isInTransit?: boolean;
  inTransitBookingUuid?: string | null;
  garage?: string;
}

export type CrewStatus = 'Available' | 'Unavailable' | 'On Duty' | 'Off Duty' | 'On Leave';
export type CrewAvailabilityWeekday = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY';
export type CrewWeeklyAvailability = Record<CrewAvailabilityWeekday, boolean>;

/**
 * A driver. `userId`, `fullName`, `email` and `contact` come from the account in Auth; BMS keeps no
 * employee ID, initials or trip count (spec bms/0012). Initials are worked out from the name.
 */
export interface Driver {
  id: string;
  userId?: string;
  fullName: string;
  contact: string;
  email: string;
  address: string;
  licenseNo: string;
  licenseType: string;
  licenseExpiry: string;
  status: CrewStatus;
  emergencyName: string;
  emergencyContact: string;
  vehicleId: string | null;
  /** Last day of an approved leave or an emergency, when status is On Leave (spec bms/0003). */
  leaveUntil?: string;
  availabilityReason?: string | null;
  availabilityWeekdays?: CrewWeeklyAvailability;
  availabilityIsSet?: boolean;
}

/** A helper; as with `Driver`, the account fields come from Auth (spec bms/0012). */
export interface Helper {
  id: string;
  userId?: string;
  fullName: string;
  contact: string;
  email?: string;
  status: CrewStatus;
  emergencyName?: string;
  emergencyContact?: string;
  /** Last day of an approved leave or an emergency, when status is On Leave (spec bms/0003). */
  leaveUntil?: string;
  availabilityReason?: string | null;
  availabilityWeekdays?: CrewWeeklyAvailability;
  availabilityIsSet?: boolean;
}

export type PaymentStatus = 'Paid' | 'Pending' | 'Partial';

export interface PostService {
  id: string;
  bookingId: string;
  bookingNo?: string;
  client: string;
  serviceDate: string;
  paymentStatus: PaymentStatus;
  paymentMethod: string;
  amountPaid: string;
  overtimeHours: number;
  overtimeCharge: string;
  additionalServices: string[];
  additionalMaterials: string[];
  arrivalStatus: 'On Time' | 'Delayed';
  delayMinutes?: number;
  completionNotes: string;
  processedAt?: string;
}

export interface ScheduleEntry {
  id: string;
  /** The driver started the trip and it is not finished (spec bms/0050 AC-21). Set for the calendar. */
  inTransit?: boolean;
  bookingId: string;
  bookingNo?: string;
  bookingStatus: BookingStatus;
  rescheduleApprovalRequired?: boolean;
  client: string;
  service?: string;
  date: string;
  time: string;
  pickupTime?: string;
  dispatchTime?: string;
  truck?: string;
  team?: string;
  assignedDriverName?: string;
  origin: string;
  destination: string;
  garage?: string;
  deliveryType?: 'Inhouse' | 'Subcon';
  vehicleId: string | null;
  driverId: string | null;
  helperIds: string[];
  permitRequired?: boolean;
  /** The truck the customer chose when booking, if any. */
  preferredTruck?: { name: string; truckTypeId: string } | null;
  status: 'Unassigned' | 'Assigned' | 'In Progress' | 'Completed';
}

export interface DailySalesEntry {
  id: string;
  sourceType?: 'collection' | 'post-service';
  bookingAmount?: string;
  addOnAmount?: string;
  date: string;
  garage: string;
  type: 'Inhouse' | 'Subcon';
  plateNumber: string;
  assignedTeam: string;
  amount: string;
  paymentRemarks: string;
  cashPayment: string;
  bdoPayment: string;
  gcashPayment: string;
  xenditPayment: string;
  totalDailySales: string;
  dateOfPayment: string;
  traceNo: string;
  clientName: string;
  checkedBy: string;
  notedBy: string;
  approvedBy: string;
  status: 'Draft' | 'Submitted';
  submittedAt?: string;
  bookingId?: string;
  bookingNo?: string;
}
