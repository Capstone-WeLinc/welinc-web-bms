export type UserRole='ADMIN'|'OPERATIONS'|'CUSTOMER_SUPPORT';
export type UserRoleAssignment={role:string;system:string};
/** One `user.systemRoles` entry: the role codes held in that system, catalog order (spec bms/0031). */
export type SystemRoles={system:string;roles:string[]};
export type User={id:string;name:string;email:string;role:UserRole;system:string;roles:UserRoleAssignment[];systems?:string[];
  /** Display only: the switcher's role tags. `[]` from an older welinc-auth (spec bms/0031). */
  systemRoles?:SystemRoles[];
  /** Display only: shows the switcher's Suite management card (spec bms/0031). */
  suiteAdmin?:boolean};
