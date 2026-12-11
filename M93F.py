import re

# Διάβασε το app.js
with open('ui/app.js', 'r', encoding='utf-8') as f:
    content = f.read()

# Βρες το template που παράγει τα tracks
# Ψάχνουμε για κάτι σαν: '<div class="qrow...">' + list.map((i, k) => ...)
pattern = r"('<div class=\"qrow\"[^']*)'\s*\+\s*list\.map\(\(i,\s*k\)\s*=>"

match = re.search(pattern, content)
if not match:
    print("Δεν βρέθηκε template tracks")
    exit(1)

# Βρες πού τελειώνει το map (συνήθως με .join(''))
map_start = match.start()
# Ψάξε για το .join που κλείνει το map
join_pattern = r"\)\.join\(''\)"
join_match = re.search(join_pattern, content[map_start:])
if not join_match:
    print("Δεν βρέθηκε .join")
    exit(1)

map_end = map_start + join_match.end()
track_template = content[map_start:map_end]

print("Βρέθηκε template tracks:")
print(track_template[:200])
print("...")

# Πρόσθεσε το checkbox στο τέλος κάθε track
# Ψάξε για το τελευταίο </button> ή </span> πριν το κλείσιμο
# Συνήθως το template τελειώνει με κάτι σαν: ' + '</button></div>'
# Πρέπει να βάλουμε το checkbox ΠΡΙΝ το </div>

# Αντικατάστησε: '</div>' με: ' + (sel.mode === \'tracks\' ? \'<input type="checkbox" class="selcheck"\' + (sel.ids.has(i.id) ? \' checked\' : \'\') + \' tabindex="-1">\</input>\' : \'\') + \'</div>\'

# Πρώτα, βρες αν υπάρχει ήδη selcheck στο template
if 'selcheck' in track_template:
    print("Το selcheck υπάρχει ήδη στο template")
    exit(0)

# Αντικατάστησε το τελευταίο '</div>' με το checkbox
new_template = re.sub(
    r"'\s*\+\s*'</div>'\s*(?:\)\.join)?",
    r"' + (sel.mode === 'tracks' ? '<input type=\"checkbox\" class=\"selcheck\"' + (sel.ids.has(i.id) ? ' checked' : '') + ' tabindex=\"-1\"></input>' : '') + '</div>'",
    track_template,
    flags=re.DOTALL
)

if new_template == track_template:
    print("Δεν έγινε αντικατάσταση - δοκιμάζω εναλλακτικό pattern")
    # Δοκίμασε άλλο pattern
    new_template = re.sub(
        r"'</div>'",
        r"' + (sel.mode === 'tracks' ? '<input type=\"checkbox\" class=\"selcheck\"' + (sel.ids.has(i.id) ? ' checked' : '') + ' tabindex=\"-1\"></input>' : '') + '</div>'",
        track_template,
        count=1
    )

# Αντικατάστησε στο content
new_content = content[:map_start] + new_template + content[map_end:]

# Γράψε πίσω
with open('ui/app.js', 'w', encoding='utf-8') as f:
    f.write(new_content)

print("Προστέθηκε selcheck στο template tracks")
