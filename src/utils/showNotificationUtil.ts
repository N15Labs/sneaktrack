
export function showNotification(message: string) {
  if (typeof window === "undefined") return;

  if (Notification.permission === "granted") {
    new Notification("SneakTrack", { body: message });
  } else if (Notification.permission !== "denied") {
    Notification.requestPermission().then((permission) => {
      if (permission === "granted") {
        new Notification("SneakTrack", { body: message });
      }
    });
  } else {
    console.log(" Notification:", message);
  }
}
