# Builds the picture in the matching journey emails (server/journey.js) from three phone screenshots of the web app:
# the chat, the placement page with its steps, and the "what happens next" card.
# Usage: python3 scripts/make-placement-images.py SHOTS_DIR OUT_DIR
# SHOTS_DIR holds 1-chat.png, 2-placement.png and 3-next-step.png (iPhone 13 size, from the seeded demo).
import sys
from PIL import Image, ImageDraw, ImageFilter
D, OUT = sys.argv[1], sys.argv[2]
INK = (28, 29, 36)

def phone(shot, w):
    """A screenshot in a dark phone frame with rounded corners, on a transparent background."""
    img = Image.open(f'{D}/{shot}').convert('RGB')
    h = round(w * img.height / img.width)
    b = round(w * 0.035)
    fr = Image.new('RGBA', (w + 2 * b, h + 2 * b), (0, 0, 0, 0))
    ImageDraw.Draw(fr).rounded_rectangle((0, 0, fr.width - 1, fr.height - 1), round(w * 0.13), fill=INK + (255,))
    scr = img.resize((w, h), Image.LANCZOS)
    m = Image.new('L', (w, h), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, w - 1, h - 1), round(w * 0.1), fill=255)
    fr.paste(scr, (b, b), m)
    return fr

def place(canvas, ph, x, y, shadow=45):
    pad = 80  # room for the blur, so the shadow fades out instead of stopping at a hard edge
    a = Image.new('L', (ph.width + 2 * pad, ph.height + 2 * pad), 0); a.paste(ph.getchannel('A').point(lambda v: shadow if v else 0), (pad, pad))
    sh = Image.new('RGBA', a.size, (20, 30, 90, 0)); sh.putalpha(a.filter(ImageFilter.GaussianBlur(26)))
    tmp = Image.new('RGBA', canvas.size, (0, 0, 0, 0)); tmp.paste(sh, (x + 10 - pad, y + 30 - pad)); canvas.alpha_composite(tmp)
    tmp = Image.new('RGBA', canvas.size, (0, 0, 0, 0)); tmp.paste(ph, (x, y)); canvas.alpha_composite(tmp)

# Chat, placement, next step: three phones in a row, 1200 x 620, on white like the card it sits in. The middle one
# sits a little higher, as the step the email is about.
c = Image.new('RGBA', (1200, 620), (255, 255, 255, 255))
for i, shot in enumerate(['1-chat.png', '2-placement.png', '3-next-step.png']):
    place(c, phone(shot, 290), 70 + i * 375, 20 if i == 1 else 50)
c.convert('RGB').save(f'{OUT}/placement-journey.jpg', quality=82, optimize=True, progressive=True)
