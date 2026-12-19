import argparse
import json
import math
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

CANVAS_WIDTH, CANVAS_HEIGHT = 480, 640
HOST_TRANSPARENT_CROP = (20, 88, 440, 612)
FPS = 15
QUESTION_LOOP_FRAMES = 29

PART_DIR = Path(__file__).resolve().parent.parent / 'assets' / 'host' / 'rig' / 'parts'


def load_parts(part_dir):
    return {
        path.stem: Image.open(path).convert('RGBA')
        for path in sorted(part_dir.glob('*.webp'))
    }


parts = {}


META={
 'head': {'scale':.50,'pivot':(77,224),'orientation':(0,-1)},
 'torso': {'scale':.42,'pivot':(145,190),'end':(145,28)},
 'pelvis': {'scale':.42,'pivot':(98,20),'end':(98,92)},
 'upper_arm_right': {'scale':.45,'pivot':(66,53),'end':(48,151)},
 'upper_arm_left': {'scale':.45,'pivot':(56,53),'end':(75,152)},
 'forearm_right': {'scale':.45,'pivot':(45,15),'end':(45,137)},
 'forearm_left': {'scale':.45,'pivot':(45,15),'end':(45,137)},
 'hand_right': {'scale':.43,'pivot':(145,95),'orientation':(-1,0)},
 'hand_left': {'scale':.43,'pivot':(32,95),'orientation':(1,0)},
 'hand_point': {'scale':.36,'pivot':(289,247),'orientation':(-.35,-1)},
 'thigh_right': {'scale':.42,'pivot':(56,15),'end':(55,152)},
 'thigh_left': {'scale':.42,'pivot':(55,15),'end':(55,152)},
 'shin_right': {'scale':.42,'pivot':(72,22),'end':(72,270)},
 'shin_left': {'scale':.42,'pivot':(68,22),'end':(68,270)},
 'boot_right': {'scale':.38,'pivot':(184,62),'orientation':(-.65,1)},
 'boot_left': {'scale':.38,'pivot':(109,62),'orientation':(.65,1)},
}

def angle_vec(v):
    x,y=v
    return math.degrees(math.atan2(-y,x))

def dist(a,b): return math.hypot(b[0]-a[0],b[1]-a[1])

def paste_pivot(canvas, im, pivot, pos, angle=0, scale=1, opacity=1.0):
    sw=max(1,round(im.width*scale)); sh=max(1,round(im.height*scale))
    im=im.resize((sw,sh),Image.Resampling.LANCZOS)
    if opacity<1:
        im=im.copy(); aa=np.asarray(im).copy(); aa[...,3]=(aa[...,3]*opacity).astype(np.uint8); im=Image.fromarray(aa,'RGBA')
    pivot=(pivot[0]*scale,pivot[1]*scale)
    size=math.ceil(math.hypot(sw,sh)+20)
    work=Image.new('RGBA',(size,size),(0,0,0,0))
    center=(size/2,size/2)
    xy=(round(center[0]-pivot[0]),round(center[1]-pivot[1]))
    work.alpha_composite(im,xy)
    if abs(angle)>0.01:
        work=work.rotate(angle,resample=Image.Resampling.BICUBIC,center=center)
    canvas.alpha_composite(work,(round(pos[0]-center[0]),round(pos[1]-center[1])))

def draw_bone(canvas,part,start,end,extra_scale=1.0):
    meta=META[part]; im=parts[part]
    pivot=meta['pivot']; source_end=meta['end']
    base=meta['scale']*extra_scale
    sv=(source_end[0]-pivot[0],source_end[1]-pivot[1])
    tv=(end[0]-start[0],end[1]-start[1])
    slen=max(1e-6,dist((0,0),sv)*base)
    tlen=max(1e-6,dist((0,0),tv))
    scale=base*tlen/slen
    scale=max(base*.9,min(base*1.12,scale))
    rotation=angle_vec(tv)-angle_vec(sv)
    paste_pivot(canvas,im,pivot,start,rotation,scale)

def draw_oriented(canvas,part,pos,angle,extra_scale=1.0):
    meta=META[part]; im=parts[part]
    rotation=angle-angle_vec(meta['orientation'])
    paste_pivot(canvas,im,meta['pivot'],pos,rotation,meta['scale']*extra_scale)

def solve_ik(root,target,l1,l2,bend):
    dx=target[0]-root[0]; dy=target[1]-root[1]
    d=max(1e-6,math.hypot(dx,dy))
    maxd=(l1+l2)*.98
    if d>maxd:
        dx*=maxd/d; dy*=maxd/d; d=maxd
        target=(root[0]+dx,root[1]+dy)
    a=(l1*l2-l2*l2+d*d)/(2*d)
    h=math.sqrt(max(0,l1*l1-a*a))
    mx=root[0]+dx*a/d; my=root[1]+dy*a/d
    px=-dy/d*h*bend; py=dx/d*h*bend
    return (mx+px,my+py),target

def bone_len(part):
    m=META[part]
    return dist(m['pivot'],m['end'])*m['scale']

def make_background():
    y=np.linspace(0,1,CANVAS_HEIGHT)[:,None]; x=np.linspace(0,1,CANVAS_WIDTH)[None,:]
    arr=(np.array([7,11,34],dtype=np.float32)*(1-y[...,None])+np.array([12,18,46],dtype=np.float32)*y[...,None])
    arr=np.repeat(arr,CANVAS_WIDTH,axis=1)
    for cx,cy,color,strength,rad in [(0.25,0.05,np.array([20,100,180]),.55,.7),(0.78,0.08,np.array([180,20,140]),.45,.65),(0.5,1,np.array([25,35,75]),.35,.55)]:
        d=((x-cx)**2*1.4+(y-cy)**2)/rad**2
        arr+=np.exp(-d*3)[...,None]*color*strength
    arr[CANVAS_HEIGHT-80:,:,]*=.65
    bg=Image.fromarray(np.clip(arr,0,255).astype(np.uint8),'RGB')
    vm=Image.new('L',(CANVAS_WIDTH,CANVAS_HEIGHT),0); d=ImageDraw.Draw(vm); d.ellipse((-70,-40,CANVAS_WIDTH+70,CANVAS_HEIGHT+90),fill=255); vm=vm.filter(ImageFilter.GaussianBlur(35))
    return Image.composite(bg,Image.new('RGB',(CANVAS_WIDTH,CANVAS_HEIGHT),(2,4,16)),vm)

# face controls, in unscaled head-part coordinates
EYE_BOX=(35,82,125,145)
MOUTH_ROI=(34,132,126,207)
def dim_eyes(image, brightness):
    if brightness>=.999: return image
    arr=np.asarray(image).astype(np.float32).copy(); x0,y0,x1,y1=EYE_BOX
    sub=arr[y0:y1,x0:x1]; r,g,b,a=sub[...,0],sub[...,1],sub[...,2],sub[...,3]
    mask=(a>100)&(r<130)&(g>100)&(b>120)&((b-r)>50)
    sub[...,:3]=np.where(mask[...,None],sub[...,:3]*brightness,sub[...,:3])
    arr[y0:y1,x0:x1]=sub
    return Image.fromarray(np.clip(arr,0,255).astype(np.uint8),'RGBA')

def warp_vertical_roi(image,roi,scale,feather=3):
    if abs(scale-1)<.005: return image
    out=image.copy(); x0,y0,x1,y1=roi
    crop=np.asarray(image.crop(roi)).astype(np.float32); h,w=crop.shape[:2]; cy=(h-1)/2
    sy=np.clip((np.arange(h,dtype=np.float32)-cy)/scale+cy,0,h-1)
    ylo=np.floor(sy).astype(int); yhi=np.minimum(ylo+1,h-1); fy=(sy-ylo)[:,None,None]
    warped=crop[ylo]*(1-fy)+crop[yhi]*fy
    patch=Image.fromarray(np.clip(warped,0,255).astype(np.uint8),'RGBA')
    mask=Image.new('L',(w,h),0); d=ImageDraw.Draw(mask); d.rounded_rectangle((1,1,w-2,h-2),radius=10,fill=255); mask=mask.filter(ImageFilter.GaussianBlur(feather))
    pa=np.asarray(patch).copy(); pa[...,3]=(pa[...,3].astype(np.float32)*(np.asarray(mask).astype(np.float32)/255)).astype(np.uint8)
    out.alpha_composite(Image.fromarray(pa,'RGBA'),(x0,y0))
    return out

def blink_brightness(t):
    for c in (1.05,2.72):
        d=abs(t-c)
        if d<.085: return .15+.85*(d/.085)
    return 1

def mouth_scale(t, jumping=False):
    if jumping: return 1.12
    return max(.74,min(1.16,1+.12*math.sin(t*math.tau*(20/4.25))+.05*math.sin(t*math.tau*(30/4.25)+.7)))

def interp(a,b,t): return a+(b-a)*t
def interp_pos(a,b,t): return (interp(a[0],b[0],t),interp(a[1],b[1],t))
def smooth(t): return t*t*(3-2*t)

NEUTRAL={
 'root':(240,355),'lean':0,'headtilt':0,'squash':1,
 'wr':(132,410),'wl':(306,425),'ar':(190,520),'al':(292,520),
 'far':-123,'fal':-57,'har':170,'hal':10,'point':0,'handscale':1,
}
def pose(**kw):
    p=NEUTRAL.copy(); p.update(kw); return p
KEYS=[
 (0.0,pose()),
 (.45,pose(wr=(120,335),headtilt=-4,lean=-2)),
 (.85,pose(wr=(105,235),wl=(318,405),headtilt=-7,lean=-4,root=(238,352))),
 (1.20,pose(wr=(82,290),wl=(318,405),headtilt=5,lean=-2,root=(239,353))),
 (1.55,pose(wr=(115,235),wl=(318,405),headtilt=-6,lean=-4,root=(238,352))),
 (1.90,pose()),
 (2.25,pose(wr=(225,340),wl=(315,425),lean=6,headtilt=1,point=1,handscale=1.28,root=(242,354))),
 (2.70,pose(wr=(150,365),wl=(330,365),lean=-5,headtilt=-2,root=(240,350),har=195,hal=-5)),
 (3.08,pose(root=(240,379),squash=.9,wr=(158,425),wl=(320,430),lean=0,headtilt=4,ar=(184,520),al=(298,520))),
 (3.48,pose(root=(240,274),squash=1.07,wr=(110,130),wl=(370,130),ar=(207,438),al=(273,438),far=-100,fal=-80,har=190,hal=-10,headtilt=-5,lean=0)),
 (3.86,pose(root=(240,379),squash=.9,wr=(140,380),wl=(340,380),ar=(184,520),al=(298,520),headtilt=3)),
 (4.25,pose()),
]

def sample_keys(t):
    if t<=KEYS[0][0]: return KEYS[0][1]
    if t>=KEYS[-1][0]: return KEYS[-1][1]
    for i in range(len(KEYS)-1):
        t0,a=KEYS[i]; t1,b=KEYS[i+1]
        if t0<=t<=t1:
            u=smooth((t-t0)/(t1-t0))
            out={}
            for k in a:
                if isinstance(a[k],tuple): out[k]=interp_pos(a[k],b[k],u)
                else: out[k]=interp(a[k],b[k],u)
            return out
    return KEYS[-1][1]

def render_pose(p,t,bg,transparent=False):
    if transparent:
        canvas=Image.new('RGBA',(CANVAS_WIDTH,CANVAS_HEIGHT),(0,0,0,0))
    else:
        canvas=bg.copy().convert('RGBA')
    root=p['root']; lean=p['lean']; squash=p['squash']
    torso_bottom=(root[0],root[1]+3)
    torso_top=(root[0]+lean,root[1]+3-96*squash)
    neck=(torso_top[0]+lean*.15,torso_top[1]+4)
    shoulder_width=96*(1+(1-squash)*.35)
    shoulder_center=(torso_top[0]+lean*.1,torso_top[1]+26)
    shoulders={'right':(shoulder_center[0]-shoulder_width/2,shoulder_center[1]),'left':(shoulder_center[0]+shoulder_width/2,shoulder_center[1])}
    hips={'right':(root[0]-18,root[1]+15),'left':(root[0]+18,root[1]+15)}
    targets={'wr':p['wr'],'wl':p['wl'],'ar':p['ar'],'al':p['al']}
    ul=bone_len('upper_arm_right'); fl=bone_len('forearm_right'); tl=bone_len('thigh_right'); sl=bone_len('shin_right')
    elbows={}; knees={}; wrists={}; ankles={}
    for side,armkey,legkey,armbend,legbend in [('right','wr','ar',-1,1),('left','wl','al',1,-1)]:
        elbows[side],wrists[side]=solve_ik(shoulders[side],targets[armkey],ul,fl,armbend)
        knees[side],ankles[side]=solve_ik(hips[side],targets[legkey],tl,sl,legbend)
    # back limbs first
    for side in ['right','left']:
        draw_bone(canvas,'upper_arm_'+side,shoulders[side],elbows[side])
        draw_bone(canvas,'forearm_'+side,elbows[side],wrists[side])
    for side in ['right','left']:
        draw_bone(canvas,'thigh_'+side,hips[side],knees[side])
        draw_bone(canvas,'shin_'+side,knees[side],ankles[side])
    draw_bone(canvas,'pelvis',root,(root[0],root[1]+50))
    draw_bone(canvas,'torso',torso_bottom,torso_top)
    draw_oriented(canvas,'boot_right',ankles['right'],p['far'])
    draw_oriented(canvas,'boot_left',ankles['left'],p['fal'])
    # point hand blends in around the pointing beat
    point_amount=max(0,min(1,p.get('point',0)))
    if point_amount<.999:
        draw_oriented(canvas,'hand_right',wrists['right'],p['har'],extra_scale=p.get('handscale',1)*(1-point_amount*.2))
    if point_amount>.001 and 'hand_point' in parts:
        # pointing glove reads toward the viewer; pivot is deep inside the cuff/fist shape
        meta=META['hand_point']; rotation=p['har']-angle_vec(meta['orientation'])
        paste_pivot(canvas,parts['hand_point'],meta['pivot'],wrists['right'],rotation,meta['scale']*p.get('handscale',1),point_amount)
    draw_oriented(canvas,'hand_left',wrists['left'],p['hal'])
    # animated face is deformed in head-local space before skeletal rotation
    head=dim_eyes(parts['head'],blink_brightness(t))
    head=warp_vertical_roi(head,MOUTH_ROI,mouth_scale(t,p['root'][1]<320))
    meta=META['head']; rotation=(90+p['headtilt'])-angle_vec(meta['orientation'])
    paste_pivot(canvas,head,meta['pivot'],neck,rotation,meta['scale'])
    return canvas.convert('RGBA' if transparent else 'RGB')

def render_all(outdir,transparent=False):
    outdir=Path(outdir); outdir.mkdir(parents=True,exist_ok=True)
    bg=make_background(); duration=KEYS[-1][0]; count=int(duration*FPS)+1
    files=[]
    for i in range(count):
        t=i/FPS; p=sample_keys(t); im=render_pose(p,t,bg,transparent)
        path=outdir/f'{i+1:04d}.png'; im.save(path); files.append(path)
    return files,bg



def serialize_value(value):
    if isinstance(value, tuple):
        return list(value)
    if isinstance(value, dict):
        return {key: serialize_value(item) for key, item in value.items()}
    return value


def rig_metadata(frame_count):
    return {
        'name': 'Buzz rigid-part quiz-host rig',
        'canvas': {'width': CANVAS_WIDTH, 'height': CANVAS_HEIGHT, 'fps': FPS},
        'hostTransparentCrop': HOST_TRANSPARENT_CROP,
        'frameCount': frame_count,
        'durationSeconds': KEYS[-1][0],
        'partsDirectory': 'parts/',
        'parts': serialize_value(META),
        'bones': {
            'spine': ['pelvis', 'torso', 'head'],
            'rightArm': ['shoulder_right', 'upper_arm_right', 'forearm_right', 'hand_right'],
            'leftArm': ['shoulder_left', 'upper_arm_left', 'forearm_left', 'hand_left'],
            'rightLeg': ['hip_right', 'thigh_right', 'shin_right', 'boot_right'],
            'leftLeg': ['hip_left', 'thigh_left', 'shin_left', 'boot_left'],
        },
        'solver': 'two-bone analytic inverse kinematics for arms and legs; pivot-centred rigid-part rotation and bounded bone scaling',
        'face': {
            'eyeBox': EYE_BOX,
            'mouthRegionOfInterest': MOUTH_ROI,
            'blinkCentresSeconds': [1.05, 2.72],
        },
        'keyframes': [
            {'time': time, 'pose': serialize_value(pose)}
            for time, pose in KEYS
        ],
        'technique': 'true rigid-part skeletal animation with shoulder, elbow, hip and knee articulation, head tilt, torso lean, weight shift, squash-and-stretch, mouth deformation, eye blinks, viewer-pointing foreshortening and a fixed camera',
    }


def encode_webp(frames_dir, output_path):
    subprocess.run(
        [
            'ffmpeg', '-y', '-hide_banner', '-loglevel', 'error',
            '-framerate', str(FPS),
            '-i', str(frames_dir / '%04d.png'),
            '-c:v', 'libwebp_anim',
            '-lossless', '0',
            '-quality', '88',
            '-loop', '0',
            str(output_path),
        ],
        check=True,
    )


def write_question_loop(files, output_path):
    frames = [Image.open(path).convert('RGBA') for path in files[:QUESTION_LOOP_FRAMES]]
    frames[0].save(
        output_path,
        save_all=True,
        append_images=frames[1:],
        duration=int(1000 / FPS),
        loop=0,
        quality=88,
        method=4,
    )


def write_contact_sheet(files, output_path):
    indices = [0, 13, 18, 34, 40, 46, 52, 58, len(files) - 1]
    thumb_width, thumb_height = 240, 320
    columns = 3
    rows = math.ceil(len(indices) / columns)
    sheet = Image.new('RGB', (thumb_width * columns, thumb_height * rows))
    for index, frame_index in enumerate(indices):
        frame = Image.open(files[frame_index]).resize(
            (thumb_width, thumb_height),
            Image.Resampling.LANCZOS,
        )
        sheet.paste(frame, ((index % columns) * thumb_width, (index // columns) * thumb_height))
    sheet.save(output_path, quality=94, method=4)


def build(part_dir, output_dir):
    global parts
    parts = load_parts(part_dir)
    required = set(META)
    missing = sorted(required - set(parts))
    if missing:
        raise FileNotFoundError(f'missing rig parts: {", ".join(missing)}')

    output_dir.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='buzz-rig-frames-') as temp_name:
        frames_dir = Path(temp_name)
        files, _background = render_all(frames_dir)
        Image.open(files[0]).save(output_dir / 'buzz-rigged-stage-poster.webp', quality=92, method=4)
        write_contact_sheet(files, output_dir / 'buzz-rigged-contact.webp')
        encode_webp(frames_dir, output_dir / 'buzz-rigged-stage.webp')
        frame_count = len(files)

    with tempfile.TemporaryDirectory(prefix='buzz-rig-transparent-frames-') as temp_name:
        frames_dir = Path(temp_name)
        files, _background = render_all(frames_dir, transparent=True)
        for path in files:
            frame = Image.open(path)
            frame.crop(HOST_TRANSPARENT_CROP).save(path)
        Image.open(files[0]).save(output_dir / 'buzz-rigged-transparent-poster.webp', quality=92, method=4)
        encode_webp(frames_dir, output_dir / 'buzz-rigged-transparent.webp')
        write_question_loop(files, output_dir / 'buzz-rigged-question.webp')

    (output_dir / 'buzz-rig.json').write_text(
        json.dumps(rig_metadata(frame_count), indent=2) + '\n'
    )

    motion_metadata_path = output_dir.parent / 'motion' / 'buzz-motion.json'
    if motion_metadata_path.exists():
        metadata = json.loads(motion_metadata_path.read_text())
        metadata['riggedStageSequence'] = {
            'file': '../rig/buzz-rigged-stage.webp',
            'transparentFile': '../rig/buzz-rigged-transparent.webp',
            'poster': '../rig/buzz-rigged-stage-poster.webp',
            'transparentPoster': '../rig/buzz-rigged-transparent-poster.webp',
            'transparentWidth': HOST_TRANSPARENT_CROP[2] - HOST_TRANSPARENT_CROP[0],
            'transparentHeight': HOST_TRANSPARENT_CROP[3] - HOST_TRANSPARENT_CROP[1],
            'contactSheet': '../rig/buzz-rigged-contact.webp',
            'rig': '../rig/buzz-rig.json',
            'width': CANVAS_WIDTH,
            'height': CANVAS_HEIGHT,
            'fps': FPS,
            'frameCount': frame_count,
            'durationSeconds': KEYS[-1][0],
            'background': 'dark navy game-show stage with subtle blue and magenta spotlights',
            'technique': 'rigid-part skeletal animation with articulated shoulders, elbows, hips and knees, squash-and-stretch, mouth deformation, glowing-eye blinks, pointing foreshortening, fixed camera and a celebratory jump',
        }
        motion_metadata_path.write_text(json.dumps(metadata, indent=2) + '\n')

    print(f'wrote rigged stage animation to {output_dir / "buzz-rigged-stage.webp"}')


def main():
    parser = argparse.ArgumentParser()
    default_rig_dir = Path(__file__).resolve().parent.parent / 'assets' / 'host' / 'rig'
    parser.add_argument('--part-dir', type=Path, default=PART_DIR)
    parser.add_argument('--output', type=Path, default=default_rig_dir)
    args = parser.parse_args()
    build(args.part_dir, args.output)


if __name__ == '__main__':
    main()
