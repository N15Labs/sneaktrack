import { db } from "./firebaseConfig";
import { collection, doc, setDoc, getDoc, getDocs, updateDoc, arrayUnion, arrayRemove } from "firebase/firestore";

const usersRef = collection(db, "users");
const watchlistsRef = collection(db, "userWatchlists");

export const addUser = async (uid, name, email) => {
  await setDoc(doc(usersRef, uid), { name, email, createdAt: new Date() });
};

export const getUsers = async () => {
  const snapshot = await getDocs(usersRef);
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
};

export const addToWatchlist = async (userId, sneakerId) => {
  try {
    const userWatchlistRef = doc(watchlistsRef, userId);

    await setDoc(
      userWatchlistRef,
      { watchlist: arrayUnion(sneakerId) },
      { merge: true } 
    );

    console.log(`Sneaker ${sneakerId} added to watchlist for user ${userId}`);
  } catch (error) {
    console.error("Error adding to watchlist:", error);
  }
};

export const removeFromWatchlist = async (userId, sneakerId) => {
  try {
    const userWatchlistRef = doc(watchlistsRef, userId);

    await updateDoc(userWatchlistRef, {
      watchlist: arrayRemove(sneakerId),
    });

    console.log(`Sneaker ${sneakerId} removed from watchlist for user ${userId}`);
  } catch (error) {
    console.error("Error removing from watchlist:", error);
  }
};

export const getUserWatchlist = async (userId) => {
  try {
    const docSnap = await getDoc(doc(watchlistsRef, userId));

    if (docSnap.exists()) {
      return docSnap.data().watchlist || [];
    } else {
      console.log("No watchlist found for this user");
      return [];
    }
  } catch (error) {
    console.error("Error fetching watchlist:", error);
  }
};
