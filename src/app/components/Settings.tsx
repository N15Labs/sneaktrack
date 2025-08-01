"use client";

import { useState } from "react";
import { doc, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebaseClient";
import { useUser } from "@/lib/authContext";

export default function Settings() {
  const { user } = useUser();
  const [sizes, setSizes] = useState<string[]>([]);
  const [frequency, setFrequency] = useState("daily");

  const updatePreferences = async () => {
    if (!user) return;

    await setDoc(
      doc(db, "users", user.uid),
      {
        preferredSizes: sizes,
        notificationFrequency: frequency,
      },
      { merge: true }
    );

    alert(" Preferences updated!");
  };

  return (
    <div className="p-6 space-y-4">
      <h2 className="text-2xl font-bold">Notification Preferences</h2>

      <div className="space-y-2">
        <label className="block">Select Sizes:</label>
        <select
          multiple
          className="w-full border p-2"
          onChange={(e) =>
            setSizes(Array.from(e.target.selectedOptions, (o) => o.value))
          }
        >
          <option value="UK 5">UK 5</option>
          <option value="UK 6">UK 6</option>
          <option value="UK 7">UK 7</option>
          <option value="UK 8">UK 8</option>
          <option value="UK 9">UK 9</option>
          <option value="UK 10">UK 10</option>
          <option value="UK 11">UK 11</option>
        </select>
      </div>

      <div className="space-y-2">
        <label className="block">Notification Frequency:</label>
        <select
          className="w-full border p-2"
          value={frequency}
          onChange={(e) => setFrequency(e.target.value)}
        >
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="instant">Instant</option>
        </select>
      </div>

      <button
        onClick={updatePreferences}
        className="bg-primary-red text-white px-4 py-2 rounded"
      >
        Save Preferences
      </button>
    </div>
  );
}
