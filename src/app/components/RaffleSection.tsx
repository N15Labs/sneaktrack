"use client";
import { useEffect, useState } from "react";
import { collection, query, where, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebaseClient";

export function RaffleSection({ sneakerId }: { sneakerId: string }) {
  interface Raffle {
    url: string;
    retailer?: string;
    deadline?: string;
  }

  const [raffles, setRaffles] = useState<Raffle[]>([]);

  useEffect(() => {
    const fetchRaffles = async () => {
      const q = query(collection(db, "raffles"), where("sneakerId", "==", sneakerId));
      const snapshot = await getDocs(q);
      const raffleData = snapshot.docs.map((doc) => {
        const data = doc.data();
        return {
          url: data.url,
          retailer: data.retailer,
          deadline: data.deadline,
        } as Raffle;
      });
      setRaffles(raffleData);
    };

    fetchRaffles();
  }, [sneakerId]);

  if (!raffles.length) return null;

  return (
    <div className="bg-purple-900/80 text-white mt-2 p-2 rounded-md">
      <h4 className="font-bold mb-2">🎟️ Raffles</h4>
      <ul className="space-y-1 text-sm">
        {raffles.map((raffle, index) => (
          <li key={index}>
            <a
              href={raffle.url}
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              {raffle.retailer || "Retailer"} — closes {raffle.deadline || "soon"}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
