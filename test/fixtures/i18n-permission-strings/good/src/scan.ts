export const scan = () => navigator.mediaDevices.getUserMedia({ video: true });
export const where = () => navigator.geolocation.getCurrentPosition(() => {}, () => {}, { timeout: 5000 });
