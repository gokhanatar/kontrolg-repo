import CoreLocation

class LocationHelper: NSObject, CLLocationManagerDelegate {
    let manager = CLLocationManager()
    var pendingCall: CAPPluginCall?

    func fetch(_ call: CAPPluginCall) {
        pendingCall = call
        manager.delegate = self
        manager.requestWhenInUseAuthorization()
        manager.requestLocation()
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        pendingCall?.resolve()
    }
}
