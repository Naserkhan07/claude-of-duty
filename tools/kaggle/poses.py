"""A test: one operator built again for every pose, as separate bodies without a skeleton.
An entry whose first word is @someone is drawn from that operator's own picture."""
from people import LOOK, PEOPLE as _ALL
POSE = ("The exact same soldier as in the reference picture: same face, same beard, same helmet and goggles, same camouflage, same vest and pouches, same boots. {wear}. "
        "Whole figure from helmet to boots in frame, seen from the front, photoreal video game character, soft even studio lighting, plain light grey background.")
PEOPLE = {
 'rook_rifle': ('@rook', "Now standing in a firing stance, aiming a black assault rifle held in both hands, stock against the right shoulder, left hand under the handguard"),
 'rook_crouch': ('@rook', "Now crouching low on one knee, holding a black assault rifle across the chest in both hands"),
 'rook_lean': ('@rook', "Now leaning the whole upper body far to the left as if looking round a corner, holding a black assault rifle in both hands"),
 'rook_run1': ('@rook', "Now running, left knee lifted high in front, right leg pushing off behind, holding a black assault rifle across the chest in both hands"),
 'rook_run2': ('@rook', "Now running, right knee lifted high in front, left leg pushing off behind, holding a black assault rifle across the chest in both hands"),
 'rook_reload': ('@rook', "Now sitting back on both heels, reloading a black assault rifle, one hand on the magazine"),
 'rook': _ALL['rook'],
}
