import { Timestamp } from "firebase/firestore"; 

export const getAdminTimestamp = (ms: number) => Timestamp.fromMillis(ms);
