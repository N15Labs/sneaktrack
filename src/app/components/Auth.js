import { auth, provider, signInWithPopup, signOut } from "../firebaseConfig";
import { useAuthState } from "react-firebase-hooks/auth";

const Auth = () => {
  const [user] = useAuthState(auth);

  return user ? (
    <div>
      <p>Welcome, {user.displayName}</p>
      <button onClick={() => signOut(auth)}>Logout</button>
    </div>
  ) : (
    <button onClick={() => signInWithPopup(auth, provider)}>Sign in with Google</button>
  );
};

export default Auth;
