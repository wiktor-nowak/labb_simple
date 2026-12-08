# LABB Studio

Website for LABB Studio, a photo-and-film studio for rent in Bielsko-Biała. These terms describe what the studio offers to the people who rent it.

## Equipment

**Equipment Item**:
One product type the studio provides, shown as one slide with one Cutout and one set of details. Identical units are a single Equipment Item with a quantity.
_Avoid_: Slide, photo, gear piece

**Included Equipment**:
The Equipment Items a renter can use at no extra cost, because they are covered by the studio rental (*w cenie wynajmu*).
_Avoid_: Free equipment, base equipment

**Additional Equipment**:
Equipment beyond the Included Equipment that a renter can request in advance, and which may cost extra.
_Avoid_: Paid equipment, extra gear

**Cutout**:
The background-free image of one Equipment Item. Anything in the image that belongs to a different Equipment Item is greyed out, so it is clear which item the slide is about.
_Avoid_: Photo, stripped PNG

## Finding the studio

**Route Video**:
The silent film of the walk to the studio door, shown so renters can recognise the way. It is the first thing a visitor sees on the directions page.
_Avoid_: Studio video, tour, clip

**Route Scheme**:
The annotated aerial image with the route to the studio drawn on it (*dojazd*).
_Avoid_: Small map, map image

**Location Map**:
The interactive Google map showing where the studio is. It shows the place, not the route to the door.
_Avoid_: Big map

## Booking

**Booking Calendar**:
The dedicated Google calendar of studio time. It is the only record of Bookings: whatever is in it blocks the studio, and whatever is deleted from it frees the time.
_Avoid_: Schedule, database

**Booking**:
One rental of the studio for a continuous time on one day, kept as one event in the Booking Calendar. Its time is the Rental Time only, without the Buffer: whole hours, starting on a quarter hour, from tomorrow on.
_Avoid_: Reservation, appointment, event (when meaning the rental itself)

**Pending Booking**:
A Booking a visitor requested through the site and the studio has not yet approved (*oczekuje na zatwierdzenie*). It already blocks its time.
_Avoid_: Request, draft, tentative booking

**Approved Booking**:
A Booking the studio has confirmed (*zatwierdzona*). Rejecting a Pending Booking deletes it instead.
_Avoid_: Confirmed reservation, final booking

**Manage Link**:
A signed link to one Booking's page (*zarządzaj rezerwacją*), sent by email and valid for three months after the Booking's end. The studio's link approves or rejects a Pending Booking, cancels an Approved one and moves either; the client's link cancels the Booking or moves it, until the Change Deadline.
_Avoid_: Admin link, token, approval link

**Change Deadline**:
The last day a client may cancel or move their Booking themselves: two calendar days before the Booking's day. A Booking the client moves becomes a Pending Booking again; one the studio moves keeps its status.
_Avoid_: Cancellation window, cut-off

**Buffer**:
The hour before and the hour after every event in the Booking Calendar, kept free for setting up and cleaning. Two Bookings may share one Buffer hour.
_Avoid_: Margin, gap, padding

**Busy Time**:
What a visitor sees as taken: every event in the Booking Calendar together with its Buffer, merged, with no details about who or why. Timed events marked "available" are left out; all-day events always count.
_Avoid_: Occupied slots, blocked hours
