export const refreshAnswer={accessToken:'ui-test-access',expiresIn:900,sessionExpiresAt:new Date(Date.now()+30*60_000).toISOString(),sessionAbsoluteExpiresAt:new Date(Date.now()+12*60*60_000).toISOString(),user:{id:'admin-1',name:'Admin',email:'admin@example.test',roles:[{system:'BMS',role:'ADMIN'}],systems:['BMS']}};
export const mockCors={'access-control-allow-origin':'http://localhost:8004','access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,PATCH,DELETE,OPTIONS','access-control-allow-headers':'authorization,content-type'};
/** A failed help call keeps the first time help (spec bms/0089) closed, so it never covers the screen under test. */
export const helpOff={status:503,headers:mockCors,json:{}};
