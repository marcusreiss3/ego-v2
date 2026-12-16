# tira.sh <a|b|c> : captura as telas
S=D:/Mudado-do-C/Desktop/ego-v2/output/_tmp
for t in ${2:-inicio habilidades linhagens tracos mochila}; do "/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --user-data-dir=D:/Mudado-do-C/Desktop/ego-v2/output/_tmp/cr --hide-scrollbars --window-size=${3:-1440,900} --virtual-time-budget=3000 --screenshot=$S/$1-$t.png "file:///D:/Mudado-do-C/Desktop/ego-v2/previas/site/$1.html#$t" 2>/dev/null; done
ffmpeg -v error -y $(for t in inicio habilidades linhagens tracos mochila; do echo "-i $S/$1-$t.png"; done) -filter_complex "[0]scale=960:-1[a];[1]scale=960:-1[b];[2]scale=960:-1[c];[3]scale=960:-1[d];[a][b]hstack[x];[c][d]hstack[y];[x][y]vstack" -update 1 $S/$1-folha.jpg
