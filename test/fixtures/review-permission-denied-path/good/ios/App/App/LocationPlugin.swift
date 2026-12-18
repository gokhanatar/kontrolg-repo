import CoreLocation

class LocationHelper: NSObject, CLLocationManagerDelegate {
    let manager = CLLocationManager()
    var pendingCall: CAPPluginCall?

    func fetch(_ call: CAPPluginCall) {
        pendingCall = call
        manager.delegate = self
        manager.requestWhenInUseAuthorization()
        manager.requestLocation()
        DispatchQueue.main.asyncAfter(deadline: .now() + 10) { [weak self] in
            self?.pendingCall?.resolve()
        }
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        pendingCall?.resolve()
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        pendingCall?.resolve()
    }
}
