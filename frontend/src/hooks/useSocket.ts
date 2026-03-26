import { useEffect, useState } from "react";
import { getSocket } from "../lib/socket";

export function useSocket<T>(event: string, initialValue: T): T {
  const [data, setData] = useState<T>(initialValue);

  useEffect(() => {
    const socket = getSocket();
    const handler = (newData: T) => setData(newData);
    socket.on(event, handler);
    return () => {
      socket.off(event, handler);
    };
  }, [event]);

  return data;
}
