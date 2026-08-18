import React, { useEffect, useState } from "react";
import { supabase } from "../../utils/supabaseClient";

export default function RoomEnvironmentDashboard() {

  const [rooms,setRooms] = useState([]);
  const [loading,setLoading] = useState(true);

  useEffect(()=>{
    loadRooms();
  },[]);

  async function loadRooms(){

    setLoading(true);

    const { data, error } = await supabase
      .from("vw_room_environment_status")
      .select("*")
      .order("room_name");

    if(error){
      console.error("Room load error",error);
      setLoading(false);
      return;
    }

    setRooms(data || []);
    setLoading(false);
  }

  function getTempStatus(room){

    if(!room.temperature)return "normal";

    if(room.temperature > room.temperature_max)
      return "high";

    if(room.temperature < room.temperature_min)
      return "low";

    return "normal";
  }

  function getHumidityStatus(room){

    if(!room.humidity)return "normal";

    if(room.humidity > room.humidity_max)
      return "high";

    if(room.humidity < room.humidity_min)
      return "low";

    return "normal";
  }

  function getStatusColor(status){

    switch(status){

      case "high":
        return "text-red-600 font-semibold";

      case "low":
        return "text-orange-600 font-semibold";

      default:
        return "text-emerald-600";
    }
  }

  if(loading){

    return (
      <div className="p-6">
        <div className="text-gray-500">Loading environment data...</div>
      </div>
    );
  }

  return (

    <div className="p-6">

      <div className="text-xl font-semibold mb-4">
        Room Environment Monitoring
      </div>

      <div className="overflow-auto border rounded-xl">

        <table className="min-w-full text-sm">

          <thead className="bg-gray-100">

            <tr>

              <th className="px-4 py-3 text-left">Room</th>
              <th className="px-4 py-3 text-left">Temperature</th>
              <th className="px-4 py-3 text-left">Humidity</th>
              <th className="px-4 py-3 text-left">Temp Limits</th>
              <th className="px-4 py-3 text-left">Humidity Limits</th>
              <th className="px-4 py-3 text-left">Sensor</th>
              <th className="px-4 py-3 text-left">Last Reading</th>

            </tr>

          </thead>

          <tbody>

            {rooms.map((room)=>{

              const tempStatus = getTempStatus(room);
              const humStatus = getHumidityStatus(room);

              return(

                <tr
                  key={room.room_uid}
                  className="border-t"
                >

                  <td className="px-4 py-3">
                    {room.room_name}
                  </td>

                  <td className={`px-4 py-3 ${getStatusColor(tempStatus)}`}>
                    {room.temperature ?? "—"} °C
                  </td>

                  <td className={`px-4 py-3 ${getStatusColor(humStatus)}`}>
                    {room.humidity ?? "—"} %
                  </td>

                  <td className="px-4 py-3 text-gray-600">

                    {room.temperature_min} – {room.temperature_max} °C

                  </td>

                  <td className="px-4 py-3 text-gray-600">

                    {room.humidity_min} – {room.humidity_max} %

                  </td>

                  <td className="px-4 py-3">

                    {room.sensor_id || "—"}

                  </td>

                  <td className="px-4 py-3 text-gray-500">

                    {room.reading_time
                      ? new Date(room.reading_time).toLocaleString()
                      : "—"
                    }

                  </td>

                </tr>

              );
            })}

          </tbody>

        </table>

      </div>

    </div>
  );
}