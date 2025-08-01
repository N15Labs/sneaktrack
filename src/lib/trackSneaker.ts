import { db } from '@/lib/firebaseClient'; 
import { doc, setDoc } from 'firebase/firestore';
import type { Sneaker } from "@/types/sneaker";

export const trackSneaker = async (userId: string, sneaker: Sneaker) => {
  if (!sneaker.sku) {
    throw new Error("Sneaker SKU is undefined");
  }
  const docRef = doc(db, 'users', userId, 'trackedSneakers', sneaker.sku);
  await setDoc(docRef, {
    sku: sneaker.sku,
    name: sneaker.name,
    size: sneaker.userSelectedSize,
    brand: sneaker.brand,
    createdAt: new Date(),
  });
};
export type { Sneaker } from "@/types/sneaker";

