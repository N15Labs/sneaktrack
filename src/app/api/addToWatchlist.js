import { useEffect, useState } from "react";
import { addToWatchlist, getUserWatchlist } from "../database";
import { getAuth, onAuthStateChanged } from "firebase/auth";
import { app } from "../firebaseConfig";

export default function WatchlistPage() {
  const [watchlist, setWatchlist] = useState([]);
  const [userId, setUserId] = useState(null);
  const [loading, setLoading] = useState(true);
  const auth = getAuth(app);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setUserId(user.uid);
        const sneakers = await getUserWatchlist(user.uid);
        setWatchlist(sneakers);
      } else {
        setUserId(null);
        setWatchlist([]);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [auth]);

  const handleAddToWatchlist = async (sneakerId) => {
    if (!userId) {
      alert("You must be logged in to add items to your watchlist.");
      return;
    }

    try {
      await addToWatchlist(userId, sneakerId);
      setWatchlist([...watchlist, sneakerId]);
      alert("Sneaker added to your watchlist!");
    } catch (error) {
      console.error("Error adding to watchlist:", error);
      alert("Failed to add sneaker. Please try again.");
    }
  };

  return (
    <div>
      <h1>My Watchlist</h1>
      {loading ? (
        <p>Loading...</p>
      ) : userId ? (
        <>
          {watchlist.length > 0 ? (
            <ul>
              {watchlist.map((sneaker, index) => (
                <li key={index}>{sneaker}</li>
              ))}
            </ul>
          ) : (
            <p>Your watchlist is empty.</p>
          )}
          <button onClick={() => handleAddToWatchlist("SneakerID123")}>
            Add Sneaker to Watchlist
          </button>
        </>
      ) : (
        <p>Please log in to view and manage your watchlist.</p>
      )}
    </div>
  );
}
